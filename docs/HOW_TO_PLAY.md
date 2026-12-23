# Power Cut — Player's Quick-Start Guide

Welcome to the night shift. The facility's power grid is failing, and you aren't alone.

## The Golden Rule
**Threats freeze when lit and hunt in darkness.**
- **Room Lights** (`220W` each) keep entire rooms safe, but drain generator fuel and eat into your Wattage capacity.
- **Your Flashlight (`[F]`)** freezes whatever it hits directly—but its battery is limited and flickers below 20%. Recharge at **Battery Pickups** (`+35%`) or the **Charging Dock** in the Security Office (`180W`, `+18%/s`).

## Facility Layout
- **Security Office** *(Start)*: Security Terminal (CCTV), Flashlight Charging Dock (`+18%/s`), wall light switch, and door north to the Main Corridor.
- **Main Corridor**: Connects to every room—Storage west, Generator Bay east, Research Lab north.
- **Storage Room** *(West)*: Low duct you can crouch (`[C]`) through; great place to search for the Lab Keycard and Power Fuses.
- **Generator Bay** *(East)*: Houses the **Emergency Generator** (`[E]` refuels `+30%`) and the **Main Breaker Panel** (`[E]` installs fuses). Locked by the **Generator Keycard** on Nights 3–4.
- **Research Lab** *(North)*: Locked by the **Lab Keycard**. Contains the **Exit Airlock** on the north wall.

## Controls
| Key | Action |
| --- | --- |
| `W A S D` / Arrows | Move |
| `Shift` | Sprint |
| `C` / `Ctrl` | Crouch (needed for low ducts) |
| `Mouse` | Click canvas to lock mouse & look (or click-drag to turn) |
| `E` | Interact (Doors, Light Switches, Pickups, CCTV Terminal, Charging Dock, Memos, Generator, Breaker, Exit) |
| `Q` | Power OFF the Security Terminal (`280W`) while looking at it |
| `F` | Toggle Flashlight (or **IR Floodlight** inside CCTV) |
| `A` / `D` *(in CCTV)* | Switch between Cameras (`CAM 01`–`CAM 04`) |
| `M` | Mute / Unmute Audio |
| `P` / `Esc` | Pause, Settings & Field Guide (`E`/`P` exits CCTV first) |
| `R` / `Enter` | Quick Retry (Death/Victory) / Next Night (Victory) |

> **Gamepad & Touch:** Left stick moves, right stick looks, `A` interacts, `X` toggles flashlight, `B` crouches, `LB`/`L3` sprints. Touch devices show on-screen **Flashlight** and **Interact** buttons.

## How to Win a Night
> Your first **5 seconds** are a grace period (no fuel/battery drain or events) unless you open a door.
1. **Explore & Collect**: Search the **Security Office**, **Main Corridor**, and **Storage Room** for the **Lab Keycard**, **Generator Keycard** *(Nights 3–4)*, **Power Fuses**, and **Batteries**.
2. **Manage Power**: Turn off lights in rooms you aren't using (`[E]` on wall switches beside doorways) and power off the **Security Terminal** (`[Q]`) when you don't need CCTV.
   - **Auto Load-Shedding**: If load exceeds capacity, lowest-priority devices shut off automatically: **Terminal / Charger (`280W`/`180W`) → Room Lights (`220W`) → Closed Doors (`60W`)**.
   - **Brownout (8s)**: Capacity drops to `60%`. **Power Surge (8s)**: Wattage draw jumps `1.35×`.
   - **Blackout**: Fuel hits `0%`—everything shuts off. Refuel `+30%` at the **Emergency Generator** in the Generator Bay!
3. **Use CCTV Safely**: Interact (`[E]`) with the powered Security Terminal in the Security Office to view 4 cameras. Its **IR Floodlight (`[F]`)** can **remotely freeze threats** in the room you are watching.
4. **Restore the Breaker**: Bring your collected fuses to the **Main Breaker Panel** in the **Generator Bay** and press `E` to install them.
5. **Escape**: Unlock the **Research Lab Door** with your Lab Keycard, cross the lab, and interact (`[E]`) with the **Exit Airlock** on the north wall.

## Nights & Threats
| Night | Fuses | Keycards | Capacity | Active Threats |
| --- | --- | --- | --- | --- |
| **Night 1: Grid Failure** | 2 | Lab | `1000W` | Stalker *(includes guided tutorial)* |
| **Night 2: Dark Corners** | 3 | Lab | `950W` | Stalker, Lurker |
| **Night 3: False Crates** | 3 | Lab + Generator | `900W` | Stalker, Lurker, Mimic |
| **Night 4: Total Blackout** | 4 | Lab + Generator | `850W` | Stalker, Lurker, Mimic, Light-eater |

- **Stalker** *(Night 1+)*: Hunts relentlessly in the dark. Stops dead in light; hold your flashlight on it for `~5.5s` to force it to retreat.
- **Lurker** *(Night 2+)*: Waits in dark corners and lunges fast if you walk in blind. Sweep unlit rooms with your flashlight before entering.
- **Mimic** *(Night 3+)*: Disguised as a reinforced crate. It moves ONLY when you are **not looking at it** AND **it is in darkness**. Keep suspicious crates in view while backing away!
- **Light-eater** *(Night 4)*: Doesn't chase you—it feeds on active room lights to drain your generator fuel. Lure it away with your flashlight beam or lock it behind a closed door.

## Menu & Accessibility Options
- **Start Shift (Night 1)**: Begins a fresh run with Night 1's interactive tutorial prompts.
- **Continue Shift**: Resumes from your saved night checkpoint.
- **Custom Shift**: Pick any Night (`1`–`4`) and share a **Facility Seed** so friends get the exact same item and entity layout.
- **Graphics Quality**: `LOW` disables grain and lowers render scale for older laptops; `MEDIUM`/`HIGH` improve sharpness and lighting.
- **Audio Subtitles**: Displays on-screen captions for footsteps, doors, freezes, power events, and incident memos.
- **Reduced Motion**: Turns off head bob and chromatic aberration.
- **Flicker Reduction**: Softens low-battery strobe and dimming for photosensitivity safety.

> **Tip:** Play with headphones! Spatial audio lets you hear footsteps, creaks, and freeze static-cuts from any direction.
