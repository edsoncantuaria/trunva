import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { Db } from "../src/db.js";
import { isPrivateIp, resolveClientIp } from "../src/util.js";

function makeApp() {
  return createApp({
    db: new Db(":memory:"),
    mailEnv: {
      host: "smtp.example.com",
      port: 587,
      user: "",
      pass: "",
      from: "eu@trunva.example.com",
    },
    paymentEnv: {
      pixKey: "pix@trunva.example.com",
      pixCity: "SAO PAULO",
      stripeKey: "",
      stripeWebhookSecret: "whsec_test",
      mercadoPagoToken: "",
      mercadoPagoWebhookSecret: "mp_test",
      appUrl: "http://localhost:4173",
    },
    sendMail: async () => {},
  });
}

const login = (app: ReturnType<typeof createApp>, socket: string, xff: string, ip: string) =>
  app.request(
    "/api/auth/login",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-forwarded-for": xff,
        "x-real-ip": ip,
      },
      body: JSON.stringify({ email: "ninguem@teste.example.com", password: "errada" }),
    },
    { incoming: { socket: { remoteAddress: socket } } } as never,
  );

describe("resolução de IP do cliente", () => {
  it("reconhece redes privadas e loopback, inclusive IPv4 mapeado", () => {
    for (const ip of [
      "127.0.0.1",
      "::1",
      "10.1.2.3",
      "172.16.0.9",
      "192.168.1.5",
      "fc00::1",
      "fe80::1",
      "::ffff:127.0.0.1",
    ])
      expect(isPrivateIp(ip)).toBe(true);
    for (const ip of ["8.8.8.8", "200.1.2.3", "2001:4860::8888"])
      expect(isPrivateIp(ip)).toBe(false);
  });

  it("ignora cabeçalhos forjados quando o socket é público", () => {
    expect(
      resolveClientIp({
        socket: "203.0.113.7",
        forwardedFor: "1.2.3.4, 5.6.7.8",
        realIp: "9.9.9.9",
      }),
    ).toBe("203.0.113.7");
  });

  it("usa a entrada mais à direita do x-forwarded-for atrás de proxy local", () => {
    expect(
      resolveClientIp({
        socket: "::ffff:127.0.0.1",
        forwardedFor: "1.2.3.4, 198.51.100.20",
        realIp: "198.51.100.99",
      }),
    ).toBe("198.51.100.20");
    expect(resolveClientIp({ socket: undefined, forwardedFor: "198.51.100.4" })).toBe(
      "198.51.100.4",
    );
    expect(
      resolveClientIp({ socket: "10.0.0.2", forwardedFor: "invalido", realIp: "198.51.100.8" }),
    ).toBe("198.51.100.8");
  });

  it("socket público forjando x-forwarded-for continua no mesmo contador", async () => {
    const app = makeApp();
    for (let i = 0; i < 10; i++) {
      const res = await login(app, "203.0.113.7", `10.0.0.${i}`, `198.51.100.${i}`);
      expect(res.status).toBe(401);
    }
    const blocked = await login(app, "203.0.113.7", "8.8.8.8", "8.8.4.4");
    expect(blocked.status).toBe(429);
  });

  it("atrás de proxy local separa clientes pelo IP mais à direita e não escapa forjando a esquerda", async () => {
    const app = makeApp();
    for (let i = 0; i < 10; i++) {
      const res = await login(app, "127.0.0.1", `${i + 1}.1.1.1, 198.51.100.20`, "198.51.100.20");
      expect(res.status).toBe(401);
    }
    const blocked = await login(app, "::1", "203.0.113.99, 198.51.100.20", "198.51.100.20");
    expect(blocked.status).toBe(429);
    const other = await login(app, "127.0.0.1", "forjado, 198.51.100.21", "198.51.100.21");
    expect(other.status).toBe(401);
  });
});
