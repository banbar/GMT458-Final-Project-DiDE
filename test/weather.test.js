const test = require('node:test');
const assert = require('node:assert/strict');
const {createWeatherService} = require('../weather');
const clock = () => Date.parse('2026-12-24T12:26:00Z');
function fixture(url) {
  const day = url.searchParams.get('end_date');
  return {ok:true, json:async()=>({hourly:{
    time:[day+'T11:00',day+'T12:00'], temperature_2m:[3,0],
    precipitation:[1,0], wind_speed_10m:[9,13]
  }})};
}
test('default hour, zero values and rounded position', async()=>{
  let url;
  const w = await createWeatherService(u=>fixture(url=u),clock)(39.927,32.852);
  assert.equal(url.searchParams.get('latitude'),'39.93');
  assert.equal(url.searchParams.get('longitude'),'32.85');
  assert.equal(w.product,'forecast');
  assert.equal(w.temperature,0);
  assert.equal(w.precipitation,0);
  assert.equal(w.wind,13);
});
test('past submission selects event hour in archive',async()=>{
  const w=await createWeatherService(fixture,clock)(40,32,'2025-06-11T11:59:00.000Z');
  assert.equal(w.product,'archive');
  assert.equal(w.hour,'2025-06-11T11:00:00.000Z');
  assert.equal(w.temperature,3);
});
test('future, invalid dates and coordinates rejected before sending',async()=>{
  const get=createWeatherService(fixture,clock);
  for(const date of ['bad','2030-01-01T00:00:00.000Z','2024-02-31T00:00:00.000Z'])
    await assert.rejects(get(40,32,date),RangeError);
  await assert.rejects(get(91,32),RangeError);
});
test('network errors, missing hour and null values do not invent measurements',async()=>{
  for(const request of [()=>{throw Error('offline')},()=>({ok:false}),
    ()=>({ok:true,json:()=>({hourly:{time:[]}})}),
    ()=>({ok:true,json:()=>({hourly:{time:['2026-12-24T12:00'],temperature_2m:[null],precipitation:[0],wind_speed_10m:[0]}})})]){
    const w=await createWeatherService(request,clock)(40,32);
    assert.equal(w.status,'unavailable');
    assert.equal(w.temperature,undefined);
  }
});

test('24 complete UTC intervals including midnight, zero, gaps and missing rain',async()=>{
  const time=Array.from({length:25},(_,i)=>new Date(Date.UTC(2025,4,9,i)).toISOString().slice(0,16));
  const series=Array(25).fill(0);
  const get=createWeatherService(url=>{
    assert.equal(url.searchParams.get('start_date'),'2025-05-09');
    return {ok:true,json:async()=>({hourly:{time,temperature_2m:series,wind_speed_10m:series,precipitation:series}})};
  },clock);
  const rain=async()=> (await get(39,32,'2025-05-10T00:30:00.000Z')).rain24;
  series[0]=90;
  assert.equal(await rain(),0);
  series[1]=0.2;series[24]=1.5;
  assert.equal(await rain(),1.7);
  series[4]=null;
  assert.equal(await rain(),null);
  series[4]=0;time[4]=time[3];
  assert.equal(await rain(),null);
});
