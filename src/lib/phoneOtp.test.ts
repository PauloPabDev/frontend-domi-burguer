import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyOtpError, extractOtpCode, secondsLeft } from "./phoneOtp.ts";

test("saca el código de lo que teclea, pega o completa el celular", () => {
  assert.equal(extractOtpCode("123456"), "123456");
  assert.equal(extractOtpCode("123 456"), "123456");
  assert.equal(extractOtpCode("123-456"), "123456");
  assert.equal(extractOtpCode("123456 es tu código de verificación de Domi 2026."), "123456");
  assert.equal(extractOtpCode("Tu código es 004512.\n\n@domiburguer.com #004512"), "004512");
});

test("deja escribir de a un dígito e ignora letras y sobrantes", () => {
  assert.equal(extractOtpCode("12"), "12");
  assert.equal(extractOtpCode("12a3"), "123");
  assert.equal(extractOtpCode("1234567"), "123456");
  assert.equal(extractOtpCode(""), "");
  assert.equal(extractOtpCode(undefined), "");
});

test("cuenta los segundos que faltan sin bajar de cero", () => {
  assert.equal(secondsLeft(1_000, 30, 1_000), 30);
  assert.equal(secondsLeft(1_000, 30, 11_500), 20);
  assert.equal(secondsLeft(1_000, 30, 90_000), 0);
  assert.equal(secondsLeft(NaN, 30, 0), 0);
});

test("cada error lleva a algo que la persona puede hacer", () => {
  assert.equal(classifyOtpError("auth/invalid-verification-code"), "retype");
  assert.equal(classifyOtpError("auth/code-expired"), "resend");
  assert.equal(classifyOtpError("auth/account-exists-with-different-credential"), "change-number");
  assert.equal(classifyOtpError("auth/network-request-failed"), "retry");
});
