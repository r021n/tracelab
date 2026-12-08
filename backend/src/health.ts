export type Health = {
  status: "ok";
  service: "tracelab-backend";
};

export function getHealth(): Health {
  return { status: "ok", service: "tracelab-backend" };
}
