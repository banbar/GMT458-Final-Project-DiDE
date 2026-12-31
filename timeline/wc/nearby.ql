[out:json][timeout:90];
area["ISO3166-2"="TR-06"]["boundary"="administrative"]->.a;
nwr[amenity=toilets](area.a)->.wc;
(nwr(around.wc:120)[amenity=fuel];nwr(around.wc:120)[leisure=park];nwr(around.wc:120)[amenity=place_of_worship][religion=muslim];nwr(around.wc:120)[building=mosque];);
out geom;
