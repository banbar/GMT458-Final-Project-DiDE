# Run the Beytepe Docker demo

This demo runs DiDE and PostGIS locally, adds one synthetic public point on the Beytepe campus, and runs the repository's Python test against the live GeoJSON export. Docker Desktop (or Docker Engine with Compose v2) must be running. The first run downloads the images and builds the web app from the repository's Dockerfile.

## Windows

Download or clone the full `2200674055-dide-final` branch. Open the extracted project folder, then open `docker-demo` and double-click `Baslat.cmd`. A successful check ends with `Ran 1 test` and `OK`. Open [the local DiDE app](http://127.0.0.1:3001) to view it.

## Command line

From the repository root, run the following commands in order on Windows, macOS or Linux.

```sh
docker compose -f docker-demo/compose.yaml up -d --build --wait web
docker compose -f docker-demo/compose.yaml run --rm verify
```

The first command builds the image `dide-beytepe-web:local`, starts the app on port 3001 and waits for its database connection. The demo keeps its own data and locally generated keys in Docker volumes. The second command runs `tests/test_beytepe_export.py` against the web container. It opens the exported ZIP and checks that the labelled point has coordinates `[32.73185, 39.87009]` in longitude, latitude order.

To stop the demo and keep its data for another run:

```sh
docker compose -f docker-demo/compose.yaml down
```

If startup fails, inspect `docker compose -f docker-demo/compose.yaml logs --tail=30 db web`. If the live test returns HTTP 429 after several runs, wait 10 minutes before trying again.
