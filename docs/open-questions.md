# Open questions

The earlier data-ownership gaps are now decided; see [data-ownership.md](data-ownership.md) and
decisions D20 to D23 in [decisions.md](decisions.md). These items are still open:

| #   | Topic                 | Question                                                                                   |
| --- | --------------------- | ------------------------------------------------------------------------------------------ |
| 1   | Online payment        | Which gateway, and how a verified payment moves a request from Awaiting payment to Booked. |
| 2   | Push notifications    | FCM / Expo push setup and which events notify the driver and provider.                     |
| 3   | Kong JWT plugin       | Turn on JWT checks at the gateway too and set `AUTH_TRANSITION=false` everywhere.          |
| 4   | Disputes and vehicles | Dispute details for admins and a saved vehicle list for drivers.                           |
| 5   | Map servers           | Hosted tiles / OSRM for production instead of the public demo servers.                     |
