const {PGlite} = require('@electric-sql/pglite')
const {vector} = require('@electric-sql/pglite-pgvector')
const fs = require('node:fs')
;(async()=>{
  const {vectors,n,sql} = JSON.parse(fs.readFileSync(0,'utf8'))
  const db = new PGlite({extensions:{vector}})
  await db.exec('CREATE EXTENSION vector; CREATE TABLE report_vectors(report_id integer primary key,embedding vector(384), model text)')
  for(let i=0;i<n;i++) await db.query("INSERT INTO report_vectors VALUES ($1,$2,'bench')",[i,JSON.stringify(vectors[i])])
  const output=[]
  for(const v of vectors.slice(n)){
    const begin=performance.now()
    const {rows}=await db.query(sql.replaceAll(':query','$1').replaceAll(':model','$2'),[JSON.stringify(v),'bench'])
    output.push({ms:performance.now()-begin,rows})
  }
  await db.close()
  console.log(JSON.stringify(output))
})()
