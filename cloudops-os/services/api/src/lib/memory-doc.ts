/** Minimal in-memory stand-in for DynamoDBDocumentClient covering the commands the repo uses. */
export function memoryDoc() {
  const store = new Map<string, Record<string, any>>();
  const k = (pk: string, sk: string) => `${pk}|${sk}`;
  return {
    store,
    async send(cmd: any): Promise<any> {
      const name = cmd.constructor.name as string;
      const i = cmd.input;
      if (name === "GetCommand") return { Item: store.get(k(i.Key.PK, i.Key.SK)) };
      if (name === "TransactWriteCommand") {
        for (const t of i.TransactItems) {
          if (t.Put?.ConditionExpression === "attribute_not_exists(PK)" && store.has(k(t.Put.Item.PK, t.Put.Item.SK)))
            throw Object.assign(new Error("cancel"), { name: "TransactionCanceledException" });
          if (t.Put?.ExpressionAttributeValues?.[":v"] !== undefined) {
            const cur = store.get(k(t.Put.Item.PK, t.Put.Item.SK));
            if (cur?.version !== t.Put.ExpressionAttributeValues[":v"]) throw Object.assign(new Error("cancel"), { name: "TransactionCanceledException" });
          }
        }
        for (const t of i.TransactItems) {
          if (t.Put) store.set(k(t.Put.Item.PK, t.Put.Item.SK), structuredClone(t.Put.Item));
          if (t.Delete) store.delete(k(t.Delete.Key.PK, t.Delete.Key.SK));
        }
        return {};
      }
      if (name === "QueryCommand") {
        const v = i.ExpressionAttributeValues;
        const field = i.IndexName === "GSI1" ? "GSI1PK" : i.IndexName === "GSI2" ? "GSI2PK" : "PK";
        let items = [...store.values()].filter((it) => it[field] === v[":pk"]);
        if (v[":e"]) items = items.filter((it) => String(it.GSI2SK).startsWith(v[":e"]));
        if (i.IndexName) items = items.filter((it) => !it.deletedAt && (v[":f"] === undefined || !it.archived));
        return { Items: items };
      }
      throw new Error(`fake doc: unsupported ${name}`);
    },
  };
}

