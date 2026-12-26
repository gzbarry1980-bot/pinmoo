// Read-only; run with the bundled Node runtime and linked workspace dependencies.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const resolve=createRequire(new URL('../../tmp/zhongkao-spreadsheet-read/index.mjs',import.meta.url)).resolve
const {FileBlob, SpreadsheetFile}=await import(pathToFileURL(resolve('@oai/artifact-tool')).href)
for(const [year, sheetName, firstTotal, secondTotal, firstSeats, secondSeats, hash] of [
 [2023,'高中补录计划',78,129,1409,3340,'eae7a2c582b77b65070ef53e157138a43361c1b8d611e85564c0d445434495b7'],
 [2024,'高中补录计划',77,135,846,6997,'2dcb9a1556af52640684800dc54c73835903275a78e69571a4fb739aafdfb622'],
 [2025,'普通高中和中本贯通补录计划',73,147,700,9951,'503f1e4d21ef166943839769574221dce05ffe054e73ba91424c50c049d5472a'],
 [2026,'普通高中补录计划',75,151,876,7573,'82b09b85fc9598cbe298836ab54d1602db9b834f945b3e48bd9e2d016a668d42']
]){
 const root='tmp/zhongkao-official/supplement-'
 const path=root+([2023,2026].includes(year)?'seats-':'plan-')+year+'.xlsx'
 const digest = createHash('sha256').update(readFileSync(path)).digest('hex')
 assert.equal(digest,hash)
 const book=await SpreadsheetFile.importXlsx(await FileBlob.load(path))
 const range=book.worksheets.getItem(sheetName).getRange('A1:F'+(secondTotal+1))
 const data=range.values, formulas=range.formulas
 assert.deepEqual(data[2].slice(0,5),['序号','学校名称','学校性质','补录计划',year<2025?'补录最低控制线':'补录最低控制分数线'])
 const rows=data.filter(row=>Number.isInteger(row[0]))
 assert.equal(rows.length,secondTotal-5)
 rows.forEach(([i,n,kind,seats,floor],index)=>{
   assert(i===index+1 && n && kind && Number.isInteger(seats) && seats>0 && Number.isInteger(floor) && floor>=400 && floor<=810,year+' #'+i+' '+n+' '+seats+' '+floor)
 })
 for (const [first,last,total,expected] of [[4,firstTotal-1,firstTotal,firstSeats],[firstTotal+1,secondTotal-1,secondTotal,secondSeats],[4,secondTotal-1,secondTotal+1,firstSeats+secondSeats]]) {
   assert.equal(data[total-1][3],expected)
   const sum=year<2025?'=SUM(D'+secondTotal+',D'+firstTotal+')':'=D'+firstTotal+'+D'+secondTotal
   assert.equal(formulas[total-1][3],total>secondTotal?sum:'=SUM(D'+first+':D'+last+')')
   assert.equal(data.slice(first-1,last).reduce((n,row)=>n+(Number.isInteger(row[0])?row[3]:0),0),expected)
 }
 writeFileSync(root+'seats-'+year+'.json', JSON.stringify({digest,rows}))
 console.log(year,rows.length,firstSeats+secondSeats)
}
