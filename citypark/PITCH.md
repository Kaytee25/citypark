# Citypark — predictive urban parking intelligence

## The opportunity

Digital payment can make it easier to pay for parking, but it does not by itself help a driver decide where to park before arriving. Citypark proposes connecting parking occupancy, short-term demand estimates, driver choices, payment and verification in one modular workflow.

## The proposed workflow

1. **Observe:** authorized cameras or manual counts estimate occupied, vacant or uncertain bays in a zone.
2. **Predict:** current occupancy, historical patterns and expected arrivals/departures inform 15-, 30- and 60-minute estimates.
3. **Assist:** Citypark Assist (CAIMEX) can explain ranked options using destination, forecast, tariff, operating hours and walking distance—using verified service data only.
4. **Pay:** the driver confirms the zone and duration; a server-verified payment creates a time-limited parking credential.
5. **Resolve:** authorized staff review payment, session and verification evidence when a status is unclear. Enforcement decisions remain with people.
6. **Operate:** partners can review occupancy, forecasts, camera freshness, sessions and reconciliation information.

Predicted availability is not a reservation. Uncertain or stale camera observations must not be presented as confirmed vacancies.

## Who it may serve

- **Municipalities:** explore demand visibility and parking planning for selected zones.
- **Parking operators:** assess occupancy, session verification and payment reconciliation.
- **Shopping centres and private venues:** evaluate a zone-specific discovery and payment experience.
- **Campuses, hospitals and other facilities:** explore time-based visitor parking and operational monitoring.

Each organization will have its own tariffs, exemptions, staff roles and systems. Multi-operator configuration and integrations need to be scoped with partners.

## What makes the approach worth testing

Existing local services already provide digital parking payment and automated capabilities. Citypark should not claim those as unique. Its proposed differentiation is the measured integration of:

- Camera-based bay occupancy using existing or affordable cameras where suitable
- Arrival-time estimates that report freshness and uncertainty
- Recommendations that consider destination, cost, walk and forecast
- Payment and parking-session reconciliation
- Evidence that can help authorized staff investigate a discrepancy

The project has no validated performance results or proven competitive advantage yet. A pilot should test whether the integrated workflow provides practical value.

## Controlled pilot

Start with one authorized campus or private parking area. Agree camera placement and permissions, zone boundaries and capacity, tariff and operating rules, data retention, staff roles, payment requirements and a comparison baseline before collecting data.

1. Record manual occupancy counts to validate authorized camera observations.
2. Establish persistence and historical-average forecasting baselines.
3. Evaluate camera classification against manual labels, including uncertain conditions.
4. Compare forecasts against chronological held-out observations; report mean absolute error and limitations.
5. Exercise payment success, pending, failure and duplicate cases in a sandbox.
6. Review recommendation and marshal workflows with drivers and parking staff.

Proposed targets in the project brief—such as at least 90% occupancy classification under controlled conditions or updates within five seconds—are goals to test, not achieved results. Report actual outcomes and errors. Synthetic data is for functional demonstrations only and must never be represented as measured performance.

## Current demonstration status

The local prototype demonstrates:

- Driver registration and sign-in
- Clearly labeled sample parking zones and deterministic, rule-based recommendations
- A short-term occupancy estimate using current count plus illustrative arrivals minus departures, bounded by capacity
- Manual occupancy entry by the local official account
- Simulated checkout and time-limited credentials associated with a selected zone
- Plate-based marshal verification

The demo does **not** connect to a camera, GPS/geofencing, live map service, CAIMEX, EcoCash, Supabase, or an operator system. Its occupancy, distance and flow values are illustrative; recommendations are not AI-generated, availability is not live or reserved, and payment does not move money.

## Partnership request

We are looking for an authorized design partner with a controlled parking area and stakeholders from parking operations, finance, enforcement and IT/security. Together, we can validate the data, rules, privacy requirements and success measures needed to decide whether a limited pilot is justified.

## 30-second pitch

“Citypark is a proposed parking-intelligence platform that connects occupancy, arrival-time estimates, driver recommendations and payment verification. It aims to help drivers make better-informed parking choices and help authorized teams understand sessions and investigate discrepancies. We have an early sandbox demo of recommendations, manual occupancy input, checkout and plate verification. We’re looking for an authorized pilot partner to test the workflow against measured data and agreed success criteria.”

## Discovery questions for partners

- Which parking area can be used for an authorized, controlled pilot?
- What are the current occupancy, payment, enforcement and reconciliation workflows?
- Can existing cameras be used, and what permissions and retention limits apply?
- How will manual counts and camera classifications be ground-truthed?
- Which tariffs, exemptions, hours, payment channels and integrations are required?
- Is EcoCash sandbox or production access available to the project?
- What CAIMEX capabilities and competition requirements apply?
- What privacy, accessibility, connectivity, security and audit requirements apply?
- Which pilot measures and thresholds would justify a next phase?

## Proposed development phases

1. **Hackathon demo:** controlled occupancy, baseline estimate, recommendation, payment simulation and marshal verification.
2. **Controlled pilot:** collect authorized observations and measure camera and forecast performance.
3. **Operator integration:** add approved payment and camera integrations with operational controls.
4. **Multi-operator:** explore discovery and payments across participating operators.
5. **Smart-city expansion:** consider larger camera/IoT networks and municipal planning after partner validation.
