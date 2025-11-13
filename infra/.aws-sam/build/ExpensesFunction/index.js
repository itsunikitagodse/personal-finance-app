import {
  DynamoDBClient
} from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  QueryCommand,
  PutCommand,
  UpdateCommand,
  DeleteCommand,
  GetCommand
} from "@aws-sdk/lib-dynamodb";
import { SNSClient, PublishCommand } from "@aws-sdk/client-sns";
import { v4 as uuidv4 } from "uuid";

// ---- AWS clients ----
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const sns = new SNSClient({});

// ---- Env vars ----
const EXPENSES_TABLE = process.env.EXPENSES_TABLE;
const SETTINGS_TABLE = process.env.SETTINGS_TABLE;
const ALERTS_TOPIC_ARN = process.env.ALERTS_TOPIC_ARN;
const CORS_ORIGIN = process.env.CORS_ORIGIN || "*";

// ---- Common responses ----
const corsHeaders = {
  "Access-Control-Allow-Origin": CORS_ORIGIN,
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS"
};

const ok = (body) => ({
  statusCode: 200,
  headers: corsHeaders,
  body: JSON.stringify(body)
});

const created = (body) => ({
  statusCode: 201,
  headers: corsHeaders,
  body: JSON.stringify(body)
});

const bad = (msg) => ({
  statusCode: 400,
  headers: corsHeaders,
  body: JSON.stringify({ error: msg })
});

const serverError = (err) => ({
  statusCode: 500,
  headers: corsHeaders,
  body: JSON.stringify({ error: "Server error", detail: err.message })
});

const getUser = (event) => {
  try {
    const claims = event?.requestContext?.authorizer?.claims;
    if (!claims) return null;
    return { userId: claims.sub, email: claims.email };
  } catch {
    return null;
  }
};

// ---- helper ----
const toYMD = (d) => {
  const dt = new Date(d);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const day = String(dt.getUTCDate()).padStart(2, "0");
  return { y, m, day, iso: `${y}-${m}-${day}` };
};

// ---- main handler ----
export const handler = async (event) => {
  console.log("Event:", JSON.stringify(event, null, 2));

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers: corsHeaders, body: "{}" };
  }

  const { userId, email } = getUser(event) || {};
  if (!userId) return bad("Unauthorized");

  const method = event.httpMethod;
  const path = event.resource;

  try {
    // ======================================================
    // GET /expenses
    // ======================================================
    if (method === "GET" && path === "/expenses") {
      const qs = event.queryStringParameters || {};
      const from = qs.from;
      const to = qs.to;
      const category = qs.category;

      let KeyConditionExpression = "userId = :u";
      const ExpressionAttributeValues = { ":u": userId };

      if (from && to) {
        KeyConditionExpression += " AND sk BETWEEN :from AND :to";
        ExpressionAttributeValues[":from"] = `${from}#00000000-0000-0000-0000-000000000000`;
        ExpressionAttributeValues[":to"] = `${to}#ffffffff-ffff-ffff-ffff-ffffffffffff`;
      } else {
        const now = new Date();
        const y = now.getUTCFullYear();
        const m = String(now.getUTCMonth() + 1).padStart(2, "0");
        KeyConditionExpression += " AND begins_with(sk, :prefix)";
        ExpressionAttributeValues[":prefix"] = `${y}-${m}-`;
      }

      const res = await ddb.send(
        new QueryCommand({
          TableName: EXPENSES_TABLE,
          KeyConditionExpression,
          ExpressionAttributeValues
        })
      );

      let items = res.Items || [];
      if (category) items = items.filter((x) => x.category === category);
      return ok({ items });
    }

    // ======================================================
    // POST /expenses
    // ======================================================
    if (method === "POST" && path === "/expenses") {
      const body = JSON.parse(event.body || "{}");
      const { amount, category, date, note } = body;
      if (amount == null || category == null)
        return bad("amount and category required");

      const { y, m, day, iso } = toYMD(date || new Date().toISOString());
      const sk = `${iso}#${uuidv4()}`;
      const nowIso = new Date().toISOString();

      const item = {
        userId,
        sk,
        amount: Number(amount),
        category,
        note: note || "",
        createdAt: nowIso,
        updatedAt: nowIso,
        year: Number(y),
        month: Number(m),
        day: Number(day)
      };

      await ddb.send(new PutCommand({ TableName: EXPENSES_TABLE, Item: item }));
      const warn = await maybeAlertOnLimit(userId, email, Number(y), Number(m));
      return created({ item, warn });
    }

    // ======================================================
    // PUT /expenses/{sk}
    // ======================================================
    if (method === "PUT" && path === "/expenses/{sk}") {
      const sk = decodeURIComponent(event.pathParameters?.sk || "");
      if (!sk) return bad("Missing sk");
      const body = JSON.parse(event.body || "{}");

      const updateExp = [];
      const names = {};
      const values = {};

      for (const key of ["amount", "category", "note"]) {
        if (body[key] !== undefined) {
          updateExp.push(`#${key} = :${key}`);
          names[`#${key}`] = key;
          values[`:${key}`] =
            key === "amount" ? Number(body[key]) : body[key];
        }
      }

      names["#updatedAt"] = "updatedAt";
      updateExp.push("#updatedAt = :updatedAt");
      values[":updatedAt"] = new Date().toISOString();

      if (!updateExp.length) return bad("No fields to update");

      try {
        await ddb.send(
          new UpdateCommand({
            TableName: EXPENSES_TABLE,
            Key: { userId, sk },
            UpdateExpression: "SET " + updateExp.join(", "),
            ExpressionAttributeNames: names,
            ExpressionAttributeValues: values,
            ConditionExpression: "attribute_exists(sk)" // ✅ prevent upsert
          })
        );
      } catch (err) {
        if (err.name === "ConditionalCheckFailedException") {
          return bad("Expense not found for update");
        }
        throw err;
      }

      return ok({ updated: true });
    }

    // ======================================================
    // DELETE /expenses/{sk}
    // ======================================================
    if (method === "DELETE" && path === "/expenses/{sk}") {
      const sk = decodeURIComponent(event.pathParameters?.sk || "");
      if (!sk) return bad("Missing sk");

      try {
        await ddb.send(
          new DeleteCommand({
            TableName: EXPENSES_TABLE,
            Key: { userId, sk },
            ConditionExpression: "attribute_exists(sk)" // ✅ only delete if exists
          })
        );
      } catch (err) {
        if (err.name === "ConditionalCheckFailedException") {
          return bad("Expense not found for delete");
        }
        throw err;
      }

      return ok({ deleted: true });
    }

    // ======================================================
    // DEBUG: GET /expenses/check  (duplicate verification)
    // ======================================================
    if (method === "GET" && path === "/expenses/check") {
      const res = await ddb.send(
        new QueryCommand({
          TableName: EXPENSES_TABLE,
          KeyConditionExpression: "userId = :u",
          ExpressionAttributeValues: { ":u": userId },
        })
      );

      const items = res.Items || [];
      const grouped = {};
      for (const it of items) {
        const key = `${it.category}-${it.note}-${it.day}-${it.month}-${it.year}`;
        grouped[key] = (grouped[key] || 0) + 1;
      }

      const duplicates = Object.entries(grouped)
        .filter(([_, count]) => count > 1)
        .map(([k]) => k);

      return ok({
        total: items.length,
        duplicates,
        sample: items.slice(0, 5),
      });
    }

    // ======================================================
    // Unsupported
    // ======================================================
    return bad("Unsupported route");
  } catch (err) {
    console.error("Handler error:", err);
    return serverError(err);
  }
};

// ---- helpers ----
async function maybeAlertOnLimit(userId, email, year, month) {
  const res = await ddb.send(
    new GetCommand({ TableName: SETTINGS_TABLE, Key: { userId } })
  );
  const settings = res.Item || {};
  if (!settings.monthlyLimit) return null;

  const prefix = `${year}-${String(month).padStart(2, "0")}-`;
  const q = await ddb.send(
    new QueryCommand({
      TableName: EXPENSES_TABLE,
      KeyConditionExpression: "userId = :u AND begins_with(sk, :p)",
      ExpressionAttributeValues: { ":u": userId, ":p": prefix }
    })
  );

  const total = (q.Items || []).reduce(
    (s, it) => s + Number(it.amount || 0),
    0
  );
  const threshold = 0.9 * Number(settings.monthlyLimit);
  const near = total >= threshold && total < settings.monthlyLimit;
  const over = total >= settings.monthlyLimit;

  if ((near || over) && settings.alertsEnabled && ALERTS_TOPIC_ARN) {
    await sns.send(
      new PublishCommand({
        TopicArn: ALERTS_TOPIC_ARN,
        Subject: over ? "Budget exceeded" : "Budget nearing limit",
        Message: `Hi! You've ${
          over ? "exceeded" : "almost reached"
        } your monthly limit. Total: ${total}. Limit: ${
          settings.monthlyLimit
        }.`,
        MessageAttributes: email
          ? { email: { DataType: "String", StringValue: email } }
          : undefined
      })
    );
  }

  return { total, limit: settings.monthlyLimit, near, over };
}
