# TRINETRA-M Firmware & Serial Protocol Reference

> No live `.ino` / microcontroller firmware files are stored in this repository.
> This document records the exact non-blocking wire protocols used by the live
> Raspberry Pi 4 and Rover ESP32 `v8.5` devices so dashboard changes stay in sync
> without overwriting device code.

---

## 1. NEO-6M GPS — Raspberry Pi 4 (`UART3` / `/dev/ttyAMA3`)

The **NEO-6M GPS module is wired directly to the Raspberry Pi 4 `UART3` (`/dev/ttyAMA3`)**, **NOT** the Rover ESP32.

- **Device path**: `/dev/ttyAMA3` (enabled via `dtoverlay=uart3` in `/boot/firmware/config.txt`)
- **Baud rate**: `9600` 8N1
- **Non-blocking read rule**: Use `pyserial` with a short timeout (e.g. `timeout=0.05`) in a dedicated reader thread or `asyncio` loop — never block the main FastAPI/WebSocket loop with `time.sleep()` polling loops waiting for a fix.
- **Coordinate validation**: Indoors, NEO-6M emits empty fields or `0, 0`. Mark `gps_fix: false` when fix quality is `0` or coordinates are `(0, 0)` / `NaN`. Keep `gps_ok: true` as long as valid NMEA sentences arrive on `/dev/ttyAMA3`.
- **Published telemetry fields (`/ws` and `/sensors`)**:

| Field | Type | Notes |
|---|---|---|
| `gps_ok` | `boolean` | `true` when NMEA stream is alive on `/dev/ttyAMA3` |
| `gps_fix` | `boolean` | `true` only when a valid 2D/3D fix is locked |
| `gps_lat` | `number \| null` | WGS84 decimal degrees (`null` if no fix) |
| `gps_lon` | `number \| null` | WGS84 decimal degrees (`null` if no fix) |
| `gps_sats` | `number \| null` | Satellites in use |
| `gps_hdop` | `number \| null` | Horizontal dilution of precision |
| `gps_speed_kmh` | `number \| null` | Ground speed in km/h |
| `gps_alt_m` | `number \| null` | Altitude in metres |
| `nav.home` | `{ lat, lon } \| null` | Home coordinate used for distance-from-home & `RETURN_HOME` |

---

## 2. Robotic Arm — Rover ESP32 `v8.5` (`PCA9685` ch 0..5)

The 6-axis robotic arm is driven by the **Rover ESP32 `v8.5`** over a **PCA9685 I2C PWM driver** (channels `0..5`), receiving line-delimited ASCII commands from the Raspberry Pi (`pi_api.py`).

### HTTP Contract (`POST /arm_control`)

```json
{
  "base": 0,
  "arm": 0,
  "wrist": 0,
  "clawJ": 0,
  "claw": 0,
  "rot": 0,
  "speed": 5,
  "reset": false
}
```

- `base`, `arm`, `wrist`, `clawJ`, `claw`, `rot`: strictly `-1 | 0 | 1` (`0` = stop)
- `speed`: integer `1..10`
- `reset`: boolean (`true` sends `CMD,ARM,RESET`)

### ESP32 Serial Command Format

- **Continuous step**: `CMD,ARM,b,a,w,j,c,r,s\n`
  - `b,a,w,j,c,r` correspond to `base,arm,wrist,clawJ,claw,rot` (`-1 | 0 | 1`)
  - `s` is speed (`1..10`)
- **Reset / Home**: `CMD,ARM,RESET\n`

### PCA9685 Channel Mapping

| Channel | Joint | Payload Key |
|---|---|---|
| `0` | Base Rotate | `rot` |
| `1` | Shoulder Pitch | `arm` |
| `2` | Shoulder 2 / Elbow | `base` |
| `3` | Wrist Pitch | `wrist` |
| `4` | Claw Joint | `clawJ` |
| `5` | Gripper | `claw` |

### Non-Blocking Requirements (ESP32 `v8.5`)

- Parse incoming `CMD,ARM,...` lines incrementally into a ring/line buffer without `readStringUntil()` blocking the control loop.
- Advance servo angles using `millis()` elapsed-time stepping (no `delay()` loops) so motor drive commands, e-stop, and mode handoff remain responsive at all times.
- On pointer release or command timeout, send all-zero axes (`0,0,0,0,0,0`) to stop motion immediately.
- **Mode separation**:
  - `remote_mode`: `0 = Drive`, `1 = Arm`, `2 = Dashboard (ONLINE)`
  - Arm commands **must never** trigger autonomous `lora_auto_mode` (`0/4/5`).
