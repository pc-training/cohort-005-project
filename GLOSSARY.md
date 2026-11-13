# Cadence

An online course platform where learners buy courses and can ask for their money back.

## People

**Learner**:
A person who has bought a course or holds a seat on one.
_Avoid_: User, customer, student

**Team Buyer**:
The person who paid for a Team Licence. They may never take the course themselves.
_Avoid_: Team admin, purchaser

**Reviewer**:
A site admin who approves or declines Refund Requests.
_Avoid_: Staff, our team, us

## Purchases

**Purchase**:
One payment for one course. A Team Licence is a single Purchase covering many seats.
_Avoid_: Order, transaction

**Team Licence**:
A Purchase that buys several seats on a course for a team, so each seat can be claimed by a Learner.
_Avoid_: Bulk purchase, team purchase

**Claimed Team Seat**:
A seat on a Team Licence that a Learner has redeemed. It belongs to the team.

## Refunds

**Refund Request**:
A Learner's or Team Buyer's ask to get back the money paid for a Purchase, reviewed by a Reviewer before anything is returned. A Purchase has at most one Requested Refund Request at a time; after a decline, they may ask again while still eligible.
_Avoid_: Chargeback, Reversal, Cancellation, cancel my purchase

**Refund**:
The money returned to whoever paid when a Refund Request is approved: always the full Refundable Amount, never partial. A Refund also ends access to the course for everyone it covered.
_Avoid_: Reversal, Cancellation, partial refund

**Requested**:
The state of a Refund Request that is waiting for review.
_Avoid_: Pending, Open

**Approved**:
The state of a Refund Request that was accepted, so a Refund is issued.

**Declined**:
The state of a Refund Request that was turned down. No Refund is issued.
_Avoid_: Rejected, Denied

**Refundable Amount**:
The amount a Refund Request asks for: always what was actually paid for the Purchase. For a Team Licence, that is the whole licence.
_Avoid_: List price, refund price

**Refund Window**:
The 14 calendar days after a Purchase, including the last day, during which a Refund Request can be made.
_Avoid_: Cancel window, cancellation window

**Refund Eligibility**:
Whether a Purchase can get a Refund Request right now: inside the Refund Window, under the Watch Limit, under the Completion Limit, and with no Claimed Team Seat.
_Avoid_: Cancellation offer

**Watch Limit**:
2 hours of course video watched. A Learner at or over it has lost Refund Eligibility.

**Completion Limit**:
Half of a course's lessons completed. A Learner at or over it has lost Refund Eligibility.

**Chargeback**:
A dispute the Learner raises with their bank or card issuer, outside Cadence's own process. It is not a Refund Request.
_Avoid_: Using it for anything learners submit through Cadence
