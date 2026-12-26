// Read the legacy RAR entirely in memory, never extract user-provided paths.
const {readFileSync} = require('node:fs');
const {createHash} = require('node:crypto');
const {createExtractorFromData} = require('../../tmp/zhongkao-rar/node_modules/node-unrar-js');
async function main() {
  const bytes=readFileSync(process.argv[2]);
  const archive=await createExtractorFromData({data:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)});
  const names=[...archive.getFileList().fileHeaders].filter(i=>!i.flags.directory);
  if(names.some(i=>i.flags.encrypted)||names.reduce((sum,i)=>sum+i.unpSize,0)>2500000000)throw Error('压缩包需手动检查');
  const members=[];
  for(const {fileHeader,extraction} of archive.extract().files){
    if(fileHeader.flags.directory)continue;
    if(!extraction || extraction.length!==fileHeader.unpSize)throw Error('RAR 成员字节数异常');
    members.push([fileHeader.name,createHash('sha256').update(extraction).digest('hex'),fileHeader.crc]);
  }
  if(members.length!==names.length)throw Error('RAR 成员数异常');
  console.log(JSON.stringify(members));
}
main().catch(err=>{console.error(err.message);process.exitCode=1;});
