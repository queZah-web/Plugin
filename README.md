# Solo Leveling – Minecraft Bedrock add-on

`SoloLeveling_35.mcaddon` is the ready-to-install pack.

- `SoloLeveling_BP`, `SoloLeveling_RP`: behaviour and resource packs
- `tools/gen_textures.py`, `tools/gen_ui.py`: generate the UI textures and the JSON UI (edit these, not `ui/*.json`)
- `tools/models/`: generates the shadow army (`army.py` = the designs, `anim.py` = animations, `gen_models.py` writes geometry, textures, portraits, animations)
- `tools/preview/`: runs the scripts with a mocked game and draws every screen (approximation, not the real game)
- `tools/preview/worktest.mjs`: runs the army scripts in a tiny block world and checks gathering, delivery, items and healing
- `preview/`: images made by that simulator
