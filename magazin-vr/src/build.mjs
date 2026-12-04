import { build } from 'esbuild';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const dir=fileURLToPath(new URL('.',import.meta.url));
const r=await build({entryPoints:[dir+'app.js'],bundle:true,minify:true,format:'iife',target:'es2020',write:false,legalComments:'none'});
const js=r.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
const html=fs.readFileSync(dir+'template.html','utf8').replace('/*BUNDLE*/',()=>js);
fs.writeFileSync(dir+'../index.html',html);
console.log('Built',html.length,'characters');
