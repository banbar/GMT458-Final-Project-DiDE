// All names, dates and clusters are teaching examples, not observed incidents.
import {writeFileSync} from 'node:fs';
let seed=458;
const rand=()=>((seed=seed*16807%2147483647)/2147483647);
const features=[];
const zones=[['West',32.72,39.93],['North',32.82,39.99],['Centre',32.85,39.92],['East',32.94,39.91],['South',32.81,39.85]];
for(let m=0;m<24;m++){
 const counts=m===23?[4,5,15,8,4]:m===22?[5,5,5,4,5]:zones.map((_,j)=>2+((m*7+j*3+Math.floor(m/5))%6));
 zones.forEach(([zone,x,y],j)=>{
  for(let n=0;n<counts[j];n++){
   const created_at=new Date(Date.UTC(2025,m,n+1,11)).toISOString();
   const event_type=['Noise','Waste','Water','Air'][(n+j+m)%4];
   features.push({type:'Feature',properties:{event_id:features.length+1,created_at,event_type,zone},
    geometry:{type:'Point',coordinates:[+(x+.081*(rand()-.5)).toFixed(5),+(y+.058*(rand()-.5)).toFixed(5)]}});
  }
 });
}
writeFileSync(new URL('../public/timeline/demo.geojson',import.meta.url),JSON.stringify({type:'FeatureCollection',metadata:{synthetic:true,location_precision:'point'},features}));
console.log(features.length);
