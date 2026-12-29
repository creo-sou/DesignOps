import {mkdir,copyFile} from 'node:fs/promises';
import {build} from 'esbuild';
await mkdir('public',{recursive:true});
await copyFile('netlify/client/login.html','public/login.html');
await build({entryPoints:['netlify/client/login.js'],bundle:true,platform:'browser',format:'esm',outfile:'public/identity-login.js',minify:true});
