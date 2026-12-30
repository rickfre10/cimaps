# The `.moderncsl.json.gz` file

A gzip-compressed JSON file with the whole city, written by the mod and read by the viewer. If compression fails, the mod writes
the same content as plain `.moderncsl.json`. The current version is **3**.

- Files are saved in `%USERPROFILE%\Saved Games\Cimaps\` as `<city>_<yyyyMMdd>_<HHmmss>.moderncsl.json.gz`.
  Only the 5 most recent files of each city are kept.
- Coordinates are the game's, in meters: `x` and `z` on the ground, `y` for height.
- Segment, node and building ids are the game's own, the same ones CSL Map View uses in `.cslmap` files.
- Capacities of homes, jobs and schools are multiples of 5, because the game groups people in fives.

## Top level

| Field | Contents |
|---|---|
| `schema`, `version` | `"moderncsl"` and `3` |
| `generated`, `gameTime` | Real and in-game date of the export |
| `city`, `population` | City name and official population |
| `sampler` | `samples, intervalSeconds, fromGameTime, toGameTime`: the measurements taken since the city was loaded |
| `map` | Terrain, forests, roads, building outlines and parks |
| `lines[]` | Transit lines |
| `buildings[]` | People and jobs in each building |
| `segments[]`, `netPrefabs` | Direction, lanes and traffic of each road, and the road types used |
| `trafficLights[]` | `[node, x, z, custom 0/1]` |
| `trips` | Sampled origins and destinations |
| `districts[]`, `parks[]` | `id, name, label[x,z]`; districts also have `population` |
| `districtGrid`, `parkGrid` | The area of each district and park |
| `errors[]` | Sections that failed. The rest of the file is still valid |

## `map`

- `seaLevel`, in meters. It is 0 on maps without sea
- `terrain{size: 1081, scale: 64, u16le}`: heights as little-endian 16-bit integers in base64. Meters = value / 64.
- `water{size: 1081, scale: 64, u16le}`: depth of the simulated water at each terrain point, in the same encoding. Rivers, lakes
  and canals can be above sea level. Older files don't have it.
- `forest{size: 512, u8}`: tree density from 0 to 255, in base64.
- `nets[]`: `id, sn, en, icls, prefab, w, name?, pts[x,y,z,…]`. `sn` and `en` are the start and end nodes, and `w` is the width.
  A straight segment has 2 points and a curve has 5, from `sn` to `en`. `name` is present only for streets renamed in the game.
- `buildings[]`: `id, prefab, srv, sub, icls, parent?, subb?, fl, ai, h, pts, raw`. `pts` has the 4 corners of the lot, `h` is the
  model height in meters, `fl` holds the game's flags, and `raw` has the original values, for checking.
- `buildingPrefabs{name: {cw, cl, size, min, max, heights[]}}`: size and height profile of each model. The viewer does not use it yet.
- `parks[]`: `id, type`

## `lines[]`

`id, number, name, type` (`Bus`, `Tram`, `Train`, `Metro`…)`, color, complete, activeDay, activeNight, budget, ticketPrice,
averageInterval, length, targetVehicles`, and:

- `passengers.{residents,tourists,children,teens,youngs,adults,seniors,carOwning}.{final,avg}`: per week
- `vehicles[]`: `id, passengers, capacity, nextStop, pos[x,z]` at export time
- `stops[]`, in order:
  - `node, pos[x,y,z], district`
  - `waiting`: the game's own count
  - `waitingNow.{total,tourists,residents,children,teens,youngs,adults,seniors}`
  - `avgWaiting.{total,tourists,samples}`: average queue over the samples
  - `avgLoadToNext.{passengers,capacity,occupancy,samples}`: average load up to the next stop. `occupancy` is a percentage.
  - `path[]`: route to the next stop, as Bézier curves `[ax,az,bx,bz,cx,cz,dx,dz]`

## `buildings[]`

`id, name` (only if renamed in the game)`, prefab, service, subService, level, pos[x,z], households, residents, jobSlots, workers,
studentSlots, students, visitSlots, visitors, hotelGuests, abandoned`

## `segments[]` and `netPrefabs`

- `segments[]`: `id, prefab, sn, en, carFwd, carBwd, oneway, invert, carBan, heavyBan, traffic, trafficAvg, trafficMax, name`.
  Traffic goes from 0 to 100: `traffic` is the value at export time, and the other two are the average and the peak of the samples.
- `netPrefabs{name}`: `service, subService, halfWidth, lanes[]{type, vehicles, dir, pos, speed}`, with speed in km/h

## `trips`

Each trip is counted once.

- `completed, ongoing, modes[], purposes[]`
- `districts[]`: `[from, to, modeBits, purpose, tourist, trips]`. District 0 means no district, and -1 means outside the city.
  Bit *n* of `modeBits` refers to `modes[n]`.
- `grid{cell: 960, origin, n: 18, rows[]}`: the same by square cell, `[fromCell, toCell, modeBits, trips]`

## `districtGrid` and `parkGrid`

`resolution` (512), `cellSize` (19.2 m), `origin[x,z]` and `rows[z]`. Each row is a list of `[id, repetitions]` pairs along `x`.
Cell `(x, z)` starts at `origin + (x, z) * cellSize`. Id 0 means none.
