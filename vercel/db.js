// Adapter for the existing D1-shaped core. Turso writes are atomic, and no SQL
// statement can be supplied by a visitor (all come from core's fixed queries).
export function database(client) {
  const result = r => ({results:r.rows.map(row=>({...row})), meta:{changes:Number(r.rowsAffected)}});
  const statement = (sql,args) => ({sql,args});
  return {
    prepare(sql){return {bind(...args){
      const spec=statement(sql,args);
      return {spec,async first(){return result(await client.execute(spec)).results[0]??null},
        async all(){return result(await client.execute(spec))},async run(){return result(await client.execute(spec))}};
    }}},
    async batch(statements){return (await client.batch(statements.map(s=>s.spec),'write')).map(result)}
  };
}
