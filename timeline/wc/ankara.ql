[out:json][timeout:75];
area["ISO3166-2"="TR-06"]["boundary"="administrative"]->.a;
(
nwr["amenity"="toilets"](area.a);
nwr["toilets"="yes"](area.a);
nwr["toilets:access"~"^(yes|public|permissive)$"](area.a);
);
out center;
