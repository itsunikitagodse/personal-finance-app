
const AWS = require("aws-sdk");
const dynamo = new AWS.DynamoDB.DocumentClient();

const TABLE_NAME = process.env.TABLE_NAME;

exports.handler = async (event) => {
  try {
    const userId = event.queryStringParameters?.userId;

    const data = await dynamo
      .query({
        TableName: TABLE_NAME,
        KeyConditionExpression: "userId = :u",
        ExpressionAttributeValues: { ":u": userId },
      })
      .promise();

    const items = data.Items || [];

    const total = items.reduce((sum, item) => sum + (item.amount || 0), 0);
    const categories = {};

    for (const item of items) {
      categories[item.category] = (categories[item.category] || 0) + item.amount;
    }

    return {
      statusCode: 200,
      body: JSON.stringify({ total, categories }),
    };
  } catch (err) {
    console.error("Error generating report:", err);
    return { statusCode: 500, body: JSON.stringify({ error: err.message }) };
  }
};
