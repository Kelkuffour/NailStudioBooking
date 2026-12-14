// Makes the responsive photo files in public/img from the studio's originals in assets/photos/studio.
// Run only when a photo changes. sharp is not a project dependency; use it once:
//   npm i --no-save sharp && node scripts/images.mjs            (every photo)
//   npm i --no-save sharp && node scripts/images.mjs red-hearts (only the photos named)
// Each photo gets a full portrait version and a 3:2 crop around the nails, both at a few widths.
// The crops are set by hand below: `top` is where the crop starts, as a share of the photo's height.
import sharp from 'sharp'; import {mkdirSync} from 'fs';
const src='assets/photos/studio', out='public/img'; mkdirSync(out,{recursive:true});
const photos={ 'square-french':{top:.31}, 'almond-blossom':{top:.42}, 'gold-detail':{top:.29}, 'red-hearts':{top:.5} };
const only=process.argv.slice(2);
async function save(img,name){
  await img.clone().avif({quality:52,effort:4}).toFile(`${out}/${name}.avif`);
  await img.clone().webp({quality:74,effort:6}).toFile(`${out}/${name}.webp`);
}
for (const [name,{top}] of Object.entries(photos)) {
  if(only.length&&!only.includes(name))continue;
  const file=`${src}/${name}.jpg`, {width,height}=await sharp(file).rotate().metadata();
  for (const w of [480,720,1080,1242]) await save(sharp(file).rotate().resize({width:w}),`${name}-${w}`);
  const crop={left:0,top:Math.round(height*top),width,height:Math.round(width*2/3)};
  for (const w of [640,960,1242]) await save(sharp(file).rotate().extract(crop).resize({width:w}),`${name}-wide-${w}`);
}
// The short film: its first frame as the poster.
if(!only.length)await save(sharp(`${src}/square-french-poster.jpg`).resize({width:480}),'square-french-poster');
