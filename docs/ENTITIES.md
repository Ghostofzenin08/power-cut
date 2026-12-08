# Entity Bestiary & Counterplay

| Entity | Trigger / Behavior | Freeze Rule | Counterplay | Visual Tell |
| --- | --- | --- | --- | --- |
| **Stalker** | Hunts player through darkness using A* (`litCellPenalty`). | Freezes when any body point is lit by room light or flashlight. | Keep room lights on along escape routes; hold flashlight on it for `5.5s` to force a `retreat`. | Stutters & shifts eyes from red (hunt) to flickering pale blue (frozen). |
| **Lurker** | Waits in dark corners (`ambush`), lunges rapidly when player enters `6.5m` in the dark. | Revealed & frozen by light; retreats after `3.0s` of light. | Sweep dark corners with your flashlight before entering. | Crouched quadruped silhouette; violet eyes flare rose-red on lunge. |
| **Mimic** | Disguised as a reinforced crate; stalks only when unobserved AND unlit. | Freezes into crate pose when inside player FOV (with LOS) OR lit. | Keep suspicious crates in sight while backing out, or leave a room light on. | Subtle crate lid seam with amber slit-eyes when moving unobserved. |
| **Light-eater** | Seeks active room lights and drains generator fuel (`2.4/s`) instead of chasing player. | Does NOT freeze in room light; feeds on it. | Lure away with flashlight beam (`lured`) or seal behind closed doors. | Hovering octahedral siphon with spinning fins; flares bright yellow when draining. |
