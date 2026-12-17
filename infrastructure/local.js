import { DynamoDBClient, CreateTableCommand } from "@aws-sdk/client-dynamodb";
const endpoint = "http://127.0.0.1:8000";
const client = new DynamoDBClient({
  endpoint,
  region: "us-east-1",
  credentials: { accessKeyId: "local", secretAccessKey: "local" },
});
try {
  await client.send(
    new CreateTableCommand({
      TableName: "WattWhen",
      KeySchema: [{ AttributeName: "id", KeyType: "HASH" }],
      AttributeDefinitions: [{ AttributeName: "id", AttributeType: "S" }],
      BillingMode: "PAY_PER_REQUEST",
    }),
  );
} catch (e) {
  if (e.name !== "ResourceInUseException") throw e;
}
