# DiDE | Beytepe Docker demo

Use the repository root on branch 21967483, starting at commit 10d70b9. Extract the package there. Keep the original docker-compose.yml. Docker Desktop must be running with Linux containers. The local helper also needs Node.js. The application image uses Node 24 and the committed npm lockfile.

## Windows PowerShell

Run from the project root. The commands below work without running PowerShell script files.

```powershell
node docker/init-demo.cjs
$dc = @('compose','--env-file','docker/.env','-f','docker-compose.yml','-f','compose.beytepe.yml')
docker @dc config --services
docker @dc up -d --build --wait --wait-timeout 180 web-demo
docker @dc ps web-demo db-demo
```

On this machine the existing OSRM containers can stay running. On a fresh checkout start routing separately in the same project if needed. The first preparation may take several minutes.

```powershell
docker @dc up -d osrm-prepare osrm-car osrm-bike osrm-foot
```

Open http://localhost:3001 and sign in as **demo_supervisor**. Read only DIDE_DEMO_PASSWORD locally in docker/.env. Keep that file private and retain it with the database volume. It is generated once. The existing root .env and host PostgreSQL are not needed. Do not share full Compose config output. For local assessment only. Outbound mail and QField synchronization are not configured.

## Check the original demo

```powershell
$pw = (Get-Content docker/.env | Where-Object { $_ -match '^DIDE_DEMO_PASSWORD=' }) -replace '^DIDE_DEMO_PASSWORD=',''
$pw | docker @dc exec -T web-demo node check-demo.cjs
Remove-Variable pw
```

The check expects HTTP 200 for sign-in and analysis, 81 synthetic points, 3 clusters of 25 and 6 noise points at EPS 25 m and MinPts 5. New or edited events can change these counts. The sample uses a new illustrative campus center. It contains no original user records. The test measures correctness only. The previous JMeter tests target the host app on port 3000.

## Operations

```powershell
docker @dc logs --tail 40 web-demo
docker @dc stop web-demo db-demo
```

The two demo services retain their named volumes. The stop command leaves the OSRM services running. The database initializes only on the first start with an empty volume. If initialization fails, inspect db-demo logs locally before retrying. Keep secrets out of screenshots. Avoid removing volumes or running a project-wide down command.

Optional PowerShell shortcuts when script execution is enabled are `./docker/demo.ps1 start`, `./docker/demo.ps1 check`, `./docker/demo.ps1 routes`, `./docker/demo.ps1 logs` and `./docker/demo.ps1 stop`.

## Linux or macOS

```sh
node docker/init-demo.cjs
dc() { docker compose --env-file docker/.env -f docker-compose.yml -f compose.beytepe.yml "$@"; }
dc up -d --build --wait --wait-timeout 180 web-demo
sed -n 's/^DIDE_DEMO_PASSWORD=//p' docker/.env | dc exec -T web-demo node check-demo.cjs
dc stop web-demo db-demo
```

The Docker image packages the application. Compose supplies the private PostGIS server, initial schema, synthetic data, generated settings and optional routing services. The image is tagged locally as dide-beytepe:21967483. No registry upload is performed.
