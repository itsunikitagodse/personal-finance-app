// ✅ Use ESM imports
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
} from "@aws-sdk/lib-dynamodb";

const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const SETTINGS_TABLE = process.env.SETTINGS_TABLE;

// ✅ CORS headers
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Access-Control-Allow-Methods": "GET,PUT,OPTIONS",
};

// ✅ Response helpers
const ok = (b) => ({
  statusCode: 200,
  headers: corsHeaders,
  body: JSON.stringify(b),
});
const bad = (m) => ({
  statusCode: 400,
  headers: corsHeaders,
  body: JSON.stringify({ error: m }),
});

// ✅ Extract user from Cognito claims
const getUser = (event) => {
  const claims = event?.requestContext?.authorizer?.claims;
  if (!claims) return null;
  return { userId: claims.sub, email: claims.email };
};

// ✅ Main Lambda handler
export const handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers: corsHeaders };
  }

  const { userId } = getUser(event) || {};
  if (!userId) return bad("Unauthorized");

  try {
    // GET /settings
    if (event.httpMethod === "GET") {
      const res = await ddb.send(
        new GetCommand({ TableName: SETTINGS_TABLE, Key: { userId } })
      );
      return ok(res.Item || {});
    }

    // PUT /settings
    if (event.httpMethod === "PUT") {
      const body = JSON.parse(event.body || "{}");
      const updated = {
        userId,
        monthlyLimit: Number(body.monthlyLimit || 0),
        alertsEnabled: Boolean(body.alertsEnabled),
        updatedAt: new Date().toISOString(),
      };

      await ddb.send(new PutCommand({ TableName: SETTINGS_TABLE, Item: updated }));
      return ok(updated);
    }

    return bad("Unsupported method");
  } catch (err) {
    console.error("❌ SETTINGS ERROR:", err);
    return {
      statusCode: 500,
      headers: corsHeaders,
      body: JSON.stringify({ error: "Server error", detail: err.message }),
    };
  }
};
