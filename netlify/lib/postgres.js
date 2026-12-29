// Existing application uses a small D1 query interface. Transform only its
// fixed SQLite-specific expressions into equivalent parameterized Postgres SQL.
function translate(sql) {
 let ignore=sql.startsWith('INSERT OR IGNORE ');
 if(ignore)sql=sql.replace('INSERT OR IGNORE ','INSERT ');
 sql=sql.replace("json_set(record,'$.assignee',?,'$.events',json_insert(json_extract(record,'$.events'),'$[#]',json(?)))","(jsonb_set(jsonb_set(record::jsonb,'{assignee}',to_jsonb(?::text)),'{events}',(record::jsonb->'events')||jsonb_build_array(?::jsonb)))::text")
        .replace("json_extract(record,'$.events[#-1].id')","(record::jsonb #>> '{events,-1,id}')");
 sql=sql.replace(/\? IS NULL/g,"?::text IS NULL");
 let n=0;sql=sql.replace(/\?/g,()=>'$'+ ++n);
 return ignore?sql+' ON CONFLICT DO NOTHING':sql;
}
export function postgresDatabase({query,transaction}) {
 const convert=r=>({results:r.rows.map(row=>({...row,...(typeof row.n==='string'&&/^\d+$/.test(row.n)?{n:Number(row.n)}:{})})),meta:{changes:Number(r.rowCount??r.affectedRows??0)}});
 const execute=async (q,s)=>convert(await q(s.sql,s.args));
 return {prepare(sql){return {bind(...args){
   const spec={sql:translate(sql),args};
   return {spec,async first(){return (await execute(query,spec)).results[0]??null},async all(){return execute(query,spec)},async run(){return execute(query,spec)}};
 }}},async batch(xs){return transaction(async q=>{const results=[];for(const x of xs)results.push(await execute(q,x.spec));return results})}};
}
