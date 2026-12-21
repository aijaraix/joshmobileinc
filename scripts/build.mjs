import {build} from 'esbuild';
await import('./generate-local-seo.mjs');
await build({entryPoints:['public/upload-client.js'],bundle:true,platform:'browser',format:'esm',target:['es2022'],outfile:'public/upload.js',minify:true});
await build({entryPoints:['public/photo-upload-client.js'],bundle:true,platform:'browser',format:'esm',target:['es2022'],outfile:'public/photo-upload.js',minify:true});
await build({entryPoints:['public/owner/photo-heic-decoder-client.js'],bundle:true,platform:'browser',format:'esm',target:['es2022'],outfile:'public/owner/photo-heic-decoder.js',minify:true});
if(process.env.VERCEL_ENV==='production'&&process.env.JM_BOOKING_ENABLED==='true')await import('./smoke.mjs');
console.log('Release build complete.');
