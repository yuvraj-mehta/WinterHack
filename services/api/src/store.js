import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
} from "@aws-sdk/lib-dynamodb";
const TableName = process.env.TABLE;
let db, client;
if (TableName)
  client = DynamoDBDocumentClient.from(
    new DynamoDBClient({
      endpoint: process.env.DYNAMO_ENDPOINT,
      maxAttempts: 2,
    }),
  );
else {
  const { DatabaseSync } = await import("node:sqlite");
  db = new DatabaseSync(process.env.LOCAL_DB || ".local/watt.sqlite");
  db.exec(
    "CREATE TABLE IF NOT EXISTS demos (id TEXT PRIMARY KEY,rev INTEGER,data TEXT,ttl INTEGER)",
  );
}
export const storage = TableName
  ? process.env.DYNAMO_ENDPOINT
    ? "DynamoDB Local"
    : "DynamoDB"
  : "SQLite";
export async function read(id) {
  if (client)
    return (
      await client.send(
        new GetCommand({ TableName, Key: { id }, ConsistentRead: true }),
      )
    ).Item;
  return JSON.parse(
    db.prepare("SELECT data FROM demos WHERE id=?").get(id)?.data || "null",
  );
}
export async function save(item, previous) {
  const json = JSON.stringify(item);
  if (Buffer.byteLength(json) > 300000) throw Error("Session full");
  if (client) {
    try {
      await client.send(
        new PutCommand({
          TableName,
          Item: item,
          ConditionExpression: previous
            ? "rev = :before"
            : "attribute_not_exists(id)",
          ExpressionAttributeValues: previous
            ? { ":before": previous }
            : undefined,
        }),
      );
      return true;
    } catch (e) {
      if (e.name === "ConditionalCheckFailedException") return false;
      throw e;
    }
  }
  db.prepare("DELETE FROM demos WHERE ttl < ?").run(Date.now() / 1000);
  return !!(
    previous
      ? db
          .prepare("UPDATE demos SET data=?,rev=? WHERE id=? AND rev=?")
          .run(json, item.rev, item.id, previous)
      : db
          .prepare("INSERT OR IGNORE INTO demos VALUES(?,?,?,?)")
          .run(item.id, item.rev, json, item.ttl)
  ).changes;
}
