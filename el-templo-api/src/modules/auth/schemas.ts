import { signupAttributionBodySchema } from "../marketing/schemas";

export const registerSchema = {
  body: {
    type: "object",
    required: ["email", "password", "firstName", "lastName", "gender"],
    properties: {
      // maxLength = largo de la columna de `users` (email 255, firstName/lastName
      // 100, dni 20, phone 30). Sin tope, un valor largo llegaba al INSERT y
      // MySQL lo rechazaba con un 500. password 128: tope razonable para argon2.
      email: { type: "string", format: "email", maxLength: 255 },
      password: { type: "string", minLength: 8, maxLength: 128 },
      branchId: { type: "integer" },
      firstName: { type: "string", minLength: 1, maxLength: 100 },
      lastName: { type: "string", minLength: 1, maxLength: 100 },
      dni: { type: "string", maxLength: 20 },
      phone: { type: "string", maxLength: 30 },
      gender: {
        type: "string",
        enum: ["male", "female", "other", "unspecified"],
      },
      promoCode: { type: "string", maxLength: 50 },
      // Phase 157-03 (REF-02, D-08): self-service referral code. The referrer
      // is resolved server-side from this code — never taken raw from the body
      // (Security V4/T-157-08). Unknown/invalid codes are ignored gracefully.
      ref: { type: "string", maxLength: 32 },
      // Phase 179-04 (D-02/D-03): campo MANUAL unificado del registro (el
      // usuario tipea "¿Tenés un código?"). Acepta código de partner, promo o
      // socio — resuelto server-side (`resolveSignupCode`). Convive con
      // `ref`/`promoCode`, que las builds nativas viejas van a seguir
      // mandando por meses (Pitfall 9).
      code: { type: "string", maxLength: 24 },
      // Fase 195-07 (D-18): origen del alta (utm, referrer, plataforma...).
      attribution: signupAttributionBodySchema,
    },
  },
};

export const loginSchema = {
  body: {
    type: "object",
    required: ["email", "password"],
    properties: {
      email: { type: "string", format: "email" },
      password: { type: "string" },
      // Fase 228 (T-03): capacidad de la app nueva. Opcional; sin
      // `additionalProperties` ni cambios en `required` (la app vieja no la manda).
      camino: { type: "string", enum: ["2"] },
    },
  },
};

/** POST /forgot-password — solo el email, la respuesta es siempre la misma. */
export const forgotPasswordSchema = {
  body: {
    type: "object",
    required: ["email"],
    additionalProperties: false,
    properties: {
      email: { type: "string", format: "email", maxLength: 255 },
    },
  },
};

/**
 * POST /reset-password — email + código de 6 dígitos + contraseña nueva.
 * `minLength: 6` para la contraseña: mismo piso que `/me/change-password`.
 */
export const resetPasswordSchema = {
  body: {
    type: "object",
    required: ["email", "code", "newPassword"],
    additionalProperties: false,
    properties: {
      email: { type: "string", format: "email", maxLength: 255 },
      code: { type: "string", pattern: "^[0-9]{6}$" },
      newPassword: { type: "string", minLength: 6, maxLength: 128 },
    },
  },
};
