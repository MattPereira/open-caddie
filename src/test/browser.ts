type Handler = (request: Request) => Promise<Response>;

export const TEST_ORIGIN = "http://localhost:3000";

let browsers = 0;

function nextIp() {
  browsers += 1;
  return `10.${(browsers >> 16) & 255}.${(browsers >> 8) & 255}.${browsers & 255}`;
}

export function createBrowser(handler: Handler, ip = nextIp()) {
  const jar = new Map<string, string>();

  function keep(response: Response) {
    for (const setCookie of response.headers.getSetCookie()) {
      const [pair, ...attributes] = setCookie.split(";");
      const separator = pair.indexOf("=");
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      const expired = attributes.some((a) => /^\s*max-age=0\s*$/i.test(a));
      if (expired || value === "") jar.delete(name);
      else jar.set(name, value);
    }
    return response;
  }

  function cookie() {
    return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
  }

  function headers(extra: Record<string, string> = {}) {
    return new Headers({
      host: new URL(TEST_ORIGIN).host,
      origin: TEST_ORIGIN,
      "x-forwarded-for": ip,
      ...(jar.size > 0 && { cookie: cookie() }),
      ...extra,
    });
  }

  async function request(url: string | URL, init: RequestInit = {}) {
    const response = await handler(
      new Request(new URL(url, TEST_ORIGIN), {
        ...init,
        headers: headers(Object.fromEntries(new Headers(init.headers))),
      }),
    );
    return keep(response);
  }

  function postJson(url: string | URL, body: object) {
    return request(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  return {
    request,
    postJson,
    headers,
    cookies: jar,
    keep,
    forget: () => jar.clear(),
  };
}

export type Browser = ReturnType<typeof createBrowser>;

export function locationOf(response: Response) {
  return response.headers.get("location");
}
