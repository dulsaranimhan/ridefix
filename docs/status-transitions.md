# Request status transitions

The Request Service owns request status. The table below matches `canTransitionRequestStatus` and
the Request Service routes. Each route checks the caller's role and ownership from the JWT.

| Current status   | Allowed next status                          | How it happens in the MVP                                                                     |
| ---------------- | -------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Created          | Matching, Cancelled                          | Reserved. `POST /requests` saves a new request straight as Open for bids.                     |
| Matching         | Open for bids, Cancelled, Expired            | Reserved. Matching runs during `POST /requests` (Request -> Matching over HTTP).              |
| Open for bids    | Awaiting payment, Booked, Cancelled, Expired | The driver accepts a bid: `POST /requests/{id}/accept` books it and sets the provider.        |
| Awaiting payment | Cancelled, Expired                           | Reserved for online payment. Cash payments skip this state.                                   |
| Booked           | On the way, Cancelled                        | The assigned provider calls `PATCH /requests/{id}/status`.                                    |
| On the way       | In progress, Cancelled                       | The assigned provider calls `PATCH /requests/{id}/status`.                                    |
| In progress      | Completed, Disputed                          | The assigned provider marks it Completed; the driver can then leave a review.                 |
| Completed        | Disputed                                     | Dispute handling is planned.                                                                  |
| Cancelled        | None                                         | Final state. The driver cancels with `POST /requests/{id}/cancel` before work is In progress. |
| Expired          | None                                         | Final state.                                                                                  |
| Disputed         | None                                         | Final state.                                                                                  |

With online payment (planned), a request will become `Booked` only after the Payment Service
verifies the payment provider's signed notification. Until then the driver pays the provider in
cash and accepting a bid books the request directly.
