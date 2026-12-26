import { test } from "node:test";
import assert from "node:assert/strict";
import { canAddToHomeScreen } from "./iosInstall.ts";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)";

test("Safari y los demás navegadores de iPhone pueden agregar a Inicio", () => {
  assert.equal(canAddToHomeScreen(`${IPHONE} Version/26.0 Mobile/15E148 Safari/604.1`), true);
  assert.equal(canAddToHomeScreen(`${IPHONE} CriOS/140.0.7339.101 Mobile/15E148 Safari/604.1`), true);
  assert.equal(canAddToHomeScreen(`${IPHONE} FxiOS/143.0 Mobile/15E148 Safari/605.1.15`), true);
});

test("los navegadores dentro de otras apps no pueden", () => {
  assert.equal(canAddToHomeScreen(`${IPHONE} Mobile/22G86 Instagram 390.0.0.28.85 (iPhone15,2; iOS 18_6; es_CO)`), false);
  assert.equal(canAddToHomeScreen(`${IPHONE} Mobile/22G86 [FBAN/FBIOS;FBAV/520.0.0.38.101;FBDV/iPhone15,2]`), false);
  assert.equal(canAddToHomeScreen(`${IPHONE} GSA/380.0.788317806 Mobile/15E148 Safari/604.1`), false);
});
