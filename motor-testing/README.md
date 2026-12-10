# Motor testing

Bench tests for motors that might drive the valve. One folder per motor. These
are test benches only: none of this is part of the tank firmware, and the
firmware and app version numbers do not change with it.

| Folder | Motor | Status |
|---|---|---|
| [`12V_DC_Worm_Gear_Motor_Encoder/`](12V_DC_Worm_Gear_Motor_Encoder/) | 12 V DC worm gear reduction motor with a Hall encoder, driven through an L298N | Wiring guide and test sketch written; sketch builds; not yet tried on hardware |
| [`DM996_Servo/`](DM996_Servo/) | DM996 servo, with a test page that draws the servo angle | Sketch runs on the board; servo needs its own supply (board restarted when powering it); horn angles not yet confirmed |

The stepper motor test bench (TMC2209 / A4988) is in
[`firmware/examples/TMC2209_Motor_Test/`](../firmware/examples/TMC2209_Motor_Test/).
