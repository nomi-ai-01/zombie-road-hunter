# Licence check (before ads or Play Store)

Source of this list: CREDITS.txt, written when each asset was added. Re-check each source page before release.

## Must fix before earning money
| Item | Files | Problem | Fix |
|---|---|---|---|
| Tripo AI models made on the free plan | assets/troll.glb, assets/police.glb | Tripo's help page says free-plan outputs stay Tripo's and give no commercial rights: https://www.tripo3d.ai/help/privacy-policy/how-to-use-tripo-models-commercially | Set `TRIPO_MODELS: false` in js/data.js (built-in CC0 boss is used, no driver) and delete the two files, or make them again on a paid Tripo plan (upgrading may not cover old models, ask Tripo) |

## Should check
| Item | Risk |
|---|---|
| Real brand names and shapes: "Wrangler", "Renegade", "Willys" jeeps | The model licence (CC BY) does not cover trademarks. Play Store can reject brand names. Rename the cars before store release |
| UI pictures made with GPT | Allowed by OpenAI terms as far as we know; check the current terms of the account that made them |
| Music and weather sounds under CC BY 3.0 / 4.0 | Allowed commercially, but the Credits screen must stay in the game |

## Fine for commercial use
- CC0 (no conditions): Kenney packs, Quaternius, KayKit, ambientCG textures, rubberduck sounds, tyre sounds and fanfare.
- CC BY (allowed, credit required, already in Credits): vehicle, bird, ostrich, scenery and city models; engine, troll, wind and thunder sounds; music.
- MIT: three.js. SIL OFL: Lilita One font.
