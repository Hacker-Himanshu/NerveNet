# Product Requirements Document (PRD)

## NerveNet --- Alerts and Incident Workflow Service

**Document status:** Draft\
**Product area:** Backend --- Alerts and Incident Workflow\
**Owner:** Team Member 2\
**Version:** 1.0\
**Date:** 3 December 2026

------------------------------------------------------------------------

## 1. Product overview

NerveNet is a self-healing network incident agent. The Alerts and
Incident Workflow service is the backend component responsible for
receiving network alerts, converting them into trackable incidents,
coordinating human decisions, and recording outcomes for the React
dashboard.

The service receives Prometheus/Alertmanager webhook events through
FastAPI, validates and normalises the alert data, groups repeat alerts
with an existing incident where appropriate, persists incident records
and their history in SQLite, and exposes APIs for the dashboard to read
incidents and submit decisions.

This service coordinates the incident lifecycle. It does **not**
independently diagnose network faults or issue device-repair commands.
Diagnosis and repair execution belong to the relevant lab/runbook
components. Unclear or unsafe cases must be marked **Needs attention**
and handed to a human with the available evidence.

## 2. Problem statement

Network operations teams can receive repeated alerts for the same
underlying network problem. If every notification is handled as a
separate event, operators face noisy alert lists, duplicated work, and
difficulty understanding which problems are still active and what action
has been taken.

The team needs a small, dependable workflow service that:

-   accepts monitoring alerts in a consistent way;
-   validates and cleans incoming event data;
-   groups repeat alerts into a trackable incident instead of creating
    unnecessary duplicate incidents;
-   preserves incident details and status history;
-   makes incidents available to a dashboard;
-   records human approval, rejection, or pause decisions;
-   records the eventual outcome, including cases requiring human
    attention; and
-   keeps credentials and sensitive configuration on the backend.

Without this service, the monitoring, decision-making, execution, and
dashboard parts of NerveNet do not have a reliable shared record of an
incident's lifecycle.

## 3. Target users and personas

### Persona 1 --- Network Operations Engineer

**Needs:** A clear list of active incidents, useful evidence,
affected-device information, and a reliable record of what happened.\
**Pain points:** Repeated alerts create noise; it is difficult to track
whether an issue is being investigated, awaiting approval, or resolved.\
**Primary use:** Reviews incidents, investigates escalations, and checks
final outcomes.

### Persona 2 --- Incident Approver / Network Lead

**Needs:** Enough context to make a safe decision and a clear way to
approve, reject, or pause a proposed action.\
**Pain points:** Decisions can be unsafe when evidence is incomplete or
the proposed action is unclear.\
**Primary use:** Reviews incidents awaiting approval and records a
decision with an optional reason.

### Persona 3 --- Dashboard User / Project Demonstrator

**Needs:** A readable, current view of incidents and their lifecycle for
monitoring and demonstration.\
**Pain points:** Backend state is difficult to demonstrate if incidents
are not consistently stored or status changes are not reflected.\
**Primary use:** Views incident lists and details, and verifies that
workflow outcomes appear in the dashboard.

## 4. Goals

1.  Provide one backend entry point for supported monitoring alert
    webhooks.
2.  Validate required alert fields and normalise accepted alerts into a
    consistent internal format.
3.  Group repeat alerts into an existing incident when they represent
    the same active alert condition.
4.  Persist incidents and status/decision history in SQLite.
5.  Provide API endpoints for the dashboard to list incidents and
    retrieve incident details.
6.  Support Approve, Reject, and Pause decisions and record who/what
    submitted the decision and when, where that information is
    available.
7.  Keep unsafe, unclear, invalid, or unsupported cases from triggering
    repair; record evidence and mark them **Needs attention** when an
    incident can be created.
8.  Record handoff and final outcomes such as Resolved or Needs
    attention.
9.  Keep credentials and privileged configuration on the backend; never
    expose them to the React browser client.

## 5. Non-goals

The MVP will not:

-   diagnose root cause using an LLM or other AI model;
-   select, author, or execute network repair runbooks;
-   run device commands, change configurations, restart interfaces, or
    repair VPNs;
-   make autonomous network changes;
-   implement the full Prometheus monitoring stack or simulate network
    devices;
-   replace Prometheus or Alertmanager;
-   implement a sophisticated topology-aware alert-correlation engine;
-   manage BGP, core-routing, firewall, or physical-hardware repair;
-   provide a full ticketing platform;
-   implement user accounts, enterprise role-based access control, or
    SSO unless required by the team's deployment environment;
-   expose secrets, API keys, device credentials, or privileged
    configuration to the frontend.

## 6. Scope and feature priorities

### 6.1 MVP --- Must-have

  -----------------------------------------------------------------------
  ID                      Feature                 Requirement /
                                                  acceptance outcome
  ----------------------- ----------------------- -----------------------
  M1                      Alert webhook intake    FastAPI accepts a
                                                  sample alert payload
                                                  and returns a clear
                                                  accepted or rejected
                                                  response.

  M2                      Validation              Required fields are
                                                  checked, including
                                                  alert identity/type,
                                                  source, affected device
                                                  or target, and
                                                  timestamp. Invalid
                                                  payloads are rejected
                                                  safely with a useful
                                                  error response.

  M3                      Normalisation and       Accepted alerts are
                          cleaning                converted to a
                                                  consistent internal
                                                  representation.
                                                  Optional fields are
                                                  handled safely;
                                                  sensitive values are
                                                  not unnecessarily
                                                  forwarded to the
                                                  dashboard or logs.

  M4                      Incident creation       A valid new alert
                                                  creates an incident
                                                  with a unique incident
                                                  ID, summary, affected
                                                  device, alert type,
                                                  evidence, status, and
                                                  timestamps.

  M5                      Repeat-alert            A repeated matching
                          deduplication           alert updates the
                                                  existing active
                                                  incident's repeat count
                                                  and latest-seen time
                                                  rather than creating
                                                  another incident. The
                                                  matching rule must be
                                                  deterministic and
                                                  documented.

  M6                      SQLite persistence      Incidents and their
                                                  status/decision history
                                                  remain available after
                                                  the service restarts.

  M7                      Incident read APIs      The dashboard can list
                                                  incidents and retrieve
                                                  an individual
                                                  incident's details.

  M8                      Decision workflow       An authorised dashboard
                                                  action can record
                                                  Approve, Reject, or
                                                  Pause and update the
                                                  incident state and
                                                  history.

  M9                      Safe handoff            Unclear, unsafe,
                                                  unsupported, or
                                                  insufficiently
                                                  evidenced cases do not
                                                  trigger repair. They
                                                  are marked **Needs
                                                  attention**, with
                                                  evidence and a human
                                                  handoff explanation.

  M10                     Outcome update          The service accepts a
                                                  handoff result and
                                                  records/display states
                                                  such as Resolved or
                                                  Needs attention, with a
                                                  short explanation.

  M11                     Backend-only secrets    Credentials and
                                                  privileged
                                                  configuration remain
                                                  server-side and are not
                                                  returned in API
                                                  responses or embedded
                                                  in frontend code.

  M12                     Basic audit history     Important lifecycle
                                                  events---creation,
                                                  repeat alert, status
                                                  change, decision, and
                                                  outcome---are recorded
                                                  with timestamps.
  -----------------------------------------------------------------------

**MVP incident states**

The workflow uses the states defined in the Member 2 implementation
guide:

-   New
-   Investigating
-   Waiting for approval
-   Fixing
-   Resolved
-   Needs attention

The decision vocabulary is Approve, Reject, and Pause. Rejected
decisions and paused incidents should retain an explanatory reason where
provided. The team must agree the exact state mapping before frontend
integration.

### 6.2 V2 --- Should-have

  -----------------------------------------------------------------------
  Feature                             Description
  ----------------------------------- -----------------------------------
  Stronger correlation keys           Improve deduplication using agreed
                                      alert labels, source, affected
                                      device, alert type, and active time
                                      window.

  Incident filtering and pagination   Support filtering by status, alert
                                      type, device, and time range, plus
                                      paginated results.

  Richer audit trail                  Record decision actor, decision
                                      reason, previous state, new state,
                                      and correlation to the originating
                                      alert.

  Alert lifecycle handling            Handle alert firing/resolved
                                      notifications and define when an
                                      incident can be reopened or closed.

  Authentication and authorisation    Protect webhook and decision
                                      endpoints with an agreed
                                      authentication mechanism and
                                      approver permissions.

  Operational observability           Add structured application logs,
                                      health/readiness endpoints, and
                                      basic service metrics.

  Retention and cleanup policy        Define retention for old alerts,
                                      incidents, and audit history.
  -----------------------------------------------------------------------

### 6.3 Later --- Nice-to-have

-   Topology-aware correlation across related devices.
-   Incident grouping across multiple alert types and causal
    relationships.
-   Integration with ticketing systems such as GLPI or Zammad.
-   Notifications through chat or email.
-   Advanced analytics for alert volume, repeat rates, resolution time,
    and incident trends.
-   Multi-tenant support and configurable workflow policies.
-   Exportable incident reports.

## 7. User stories

### Alert intake and incident creation

-   As a monitoring system, I want to send an alert webhook, so that
    NerveNet can create or update an incident.
-   As a backend service, I want to validate required alert fields, so
    that incomplete or malformed events do not corrupt incident data.
-   As a network operations engineer, I want each new alert condition to
    receive a unique incident ID, so that I can track it consistently.
-   As a network operations engineer, I want repeat alerts grouped with
    the existing active incident, so that the dashboard does not become
    cluttered with duplicate incidents.
-   As a network operations engineer, I want to see the affected device,
    alert type, evidence, timestamps, and current status, so that I can
    understand the incident quickly.

### Decisions and safe handoff

-   As an incident approver, I want to approve a proposed action, so
    that the approved runbook workflow can proceed.
-   As an incident approver, I want to reject a proposed action with a
    reason, so that an unsafe or unsuitable action is not carried out.
-   As an incident approver, I want to pause an incident, so that action
    is held until it is safe to continue.
-   As a network operations engineer, I want unclear or unsafe cases
    marked Needs attention with evidence, so that a human can take over
    without the system guessing.
-   As a runbook/lab service, I want to report the execution outcome, so
    that the incident record reflects what actually happened.

### Dashboard and auditability

-   As a dashboard user, I want to list and open incidents through an
    API, so that I can monitor current work.
-   As a dashboard user, I want status changes and decisions reflected
    in the incident view, so that I can see the latest state.
-   As a network lead, I want a timestamped history of incident events
    and decisions, so that actions are traceable.
-   As a security-conscious operator, I want credentials kept on the
    backend, so that browser users cannot inspect privileged secrets.

## 8. Key user flows

### Flow A --- Receive a new alert

1.  Prometheus detects a configured network condition.
2.  Alertmanager sends a webhook to the FastAPI alert endpoint.
3.  The service validates the payload and checks its source and required
    fields.
4.  The service normalises supported fields into the internal alert
    format.
5.  The service checks whether the alert matches an existing active
    incident.
6.  If no match exists, the service creates a new incident with a unique
    ID and initial status **New**.
7.  The service stores the incident and an initial history event in
    SQLite.
8.  The service returns an acknowledgement to the webhook caller.
9.  The dashboard can retrieve and display the new incident.

### Flow B --- Receive a repeat alert

1.  Alertmanager sends another notification for an alert condition
    already represented by an active incident.
2.  The service validates and normalises the notification.
3.  The service evaluates the agreed deduplication key and
    active-incident rule.
4.  If it matches, the service updates the existing incident's repeat
    count and latest-seen timestamp.
5.  The service adds a repeat-alert event to incident history.
6.  The service returns an acknowledgement without creating a duplicate
    incident.
7.  The dashboard continues to show one incident with updated repeat
    information.

### Flow C --- Review and decide

1.  The dashboard requests the incident list.
2.  The operator opens an incident and reviews its summary, device,
    evidence, status, and proposed runbook/action when available.
3.  If approval is required, the incident is set to **Waiting for
    approval**.
4.  The approver selects **Approve**, **Reject**, or **Pause**.
5.  The dashboard submits the decision to the backend.
6.  The backend validates that the decision is allowed for the
    incident's current state.
7.  The backend records the decision, timestamp, and reason where
    supplied.
8.  The backend updates the incident state and returns the updated
    incident.
9.  The dashboard displays the new state.

### Flow D --- Escalate an unclear or unsafe case

1.  An alert or proposed action is found to be unclear, unsupported,
    unsafe, or insufficiently evidenced.
2.  The service does not trigger a repair action.
3.  The service records the available evidence and reason for
    escalation.
4.  The incident is marked **Needs attention**.
5.  The dashboard displays the handoff explanation.
6.  A human operator investigates and coordinates with the lab/runbook
    owner as appropriate.

### Flow E --- Record execution outcome and close

1.  The approved runbook/lab component performs or attempts the action
    outside this service.
2.  That component reports the outcome to the workflow service.
3.  The service records the result, explanation, and timestamp.
4.  If the outcome confirms successful resolution, the incident is
    marked **Resolved**.
5.  If verification fails, the result is unclear, or human intervention
    is required, the incident is marked **Needs attention**.
6.  The dashboard displays the final status and explanation.
7.  The incident history retains the lifecycle events.

## 9. Functional requirements and business rules

1.  **Webhook acknowledgement:** The intake endpoint must clearly
    distinguish accepted events from invalid or unsupported events.
2.  **Idempotency/deduplication:** Duplicate notifications must not
    create duplicate active incidents when they match the agreed
    deduplication rule.
3.  **Incident identity:** Every incident must have a stable, unique
    identifier.
4.  **Persistence:** Incident state and history must be persisted in
    SQLite.
5.  **State validation:** Only allowed state transitions may be
    accepted. The transition table must be agreed before implementation.
6.  **Decision validation:** Approve, Reject, and Pause must be recorded
    against an existing incident. Repeated or stale decisions must be
    handled safely.
7.  **Safety boundary:** This service tracks decisions and outcomes; it
    does not invent device commands or execute repairs itself.
8.  **Human escalation:** If a case is unclear or unsafe, no repair is
    triggered and the incident is marked Needs attention.
9.  **Outcome ownership:** The runbook/lab component reports the repair
    result; this service records and exposes it.
10. **Data minimisation:** Do not store or expose secrets in incident
    fields. Mask sensitive values before they are sent to components
    that do not need them.
11. **Backend security:** Credentials remain on the backend. The React
    application must never receive device credentials, API keys, or
    database secrets.
12. **History:** Important changes must be timestamped and retained as
    incident history.

## 10. API and integration expectations

The precise endpoint paths and payload schemas will be agreed with the
team. At minimum, the service needs the following API capabilities:

  -----------------------------------------------------------------------
  Capability              Consumer                Purpose
  ----------------------- ----------------------- -----------------------
  Receive alert webhook   Prometheus /            Accept and validate
                          Alertmanager            incoming alerts

  List incidents          React dashboard         Display incident
                                                  overview

  Get incident details    React dashboard         Display evidence,
                                                  state, decisions, and
                                                  history

  Submit decision         React dashboard         Record Approve, Reject,
                                                  or Pause

  Report execution        Runbook/lab component   Record Resolved or
  outcome                                         Needs attention

  Health check            Deployment / test       Confirm the service is
                          environment             running
  -----------------------------------------------------------------------

**Integration contract:** The service must share the incident field
list, status vocabulary, decision vocabulary, and example
request/response payloads with the frontend, monitoring, and runbook/lab
teammates before integration.

## 11. Data requirements

### Incident record

The MVP incident record must include:

-   unique incident ID;
-   short summary;
-   affected device or target;
-   alert type;
-   evidence;
-   current status;
-   proposed runbook/action, when supplied by another component;
-   approval/decision state;
-   result or outcome explanation;
-   created timestamp;
-   updated timestamp;
-   latest-seen timestamp and repeat count for deduplicated alerts.

### Incident history

The history should record:

-   incident created;
-   repeat alert received and grouped;
-   status changed;
-   approval, rejection, or pause decision submitted;
-   execution handoff/result received;
-   final outcome recorded.

Each history entry should include an event type and timestamp. Actor
identity and detailed before/after values should be included when
available and expanded in V2.

## 12. Success metrics

MVP success is measured in the test/demo environment, not claimed
production performance.

  -----------------------------------------------------------------------
  Metric                              MVP success condition
  ----------------------------------- -----------------------------------
  Alert acceptance                    A valid sample webhook is accepted
                                      and acknowledged by FastAPI.

  Validation                          Invalid or incomplete sample
                                      payloads are rejected without
                                      creating corrupt incidents.

  Incident persistence                A created incident remains
                                      available after the service
                                      restarts.

  Duplicate handling                  Re-sending the same matching alert
                                      updates one incident instead of
                                      creating a second.

  Dashboard read access               The React dashboard can list
                                      incidents and open incident
                                      details.

  Decision recording                  Approve, Reject, and Pause actions
                                      update the incident and create
                                      history entries.

  Safe escalation                     An unclear/unsafe test case is
                                      marked Needs attention and does not
                                      trigger repair.

  Outcome visibility                  A reported result appears in the
                                      incident and dashboard as Resolved
                                      or Needs attention with an
                                      explanation.

  Secret protection                   No credentials or privileged
                                      configuration appear in frontend
                                      responses or browser code.
  -----------------------------------------------------------------------

V2 may add quantitative targets for webhook processing latency, API
availability, correlation precision, and audit completeness after the
deployment and test environment are defined.

## 13. Risks and mitigations

  -----------------------------------------------------------------------
  Risk                    Impact                  Mitigation
  ----------------------- ----------------------- -----------------------
  Incorrect deduplication Different incidents may Agree a deterministic
  key                     be merged, or repeats   key and active
                          may create duplicates.  time-window rule; test
                                                  both matching and
                                                  non-matching alerts.

  Duplicate webhook       Repeated processing may Make intake processing
  delivery                inflate counts or       idempotent and persist
                          create inconsistent     repeat events safely.
                          state.                  

  Invalid or inconsistent Incidents may be        Validate required
  alert payloads          incomplete or unusable. fields and maintain
                                                  representative sample
                                                  payloads.

  Unsafe or premature     A harmful action could  Enforce state/decision
  approval                be initiated by another checks and keep repair
                          component.              execution outside this
                                                  service; escalate
                                                  unclear cases.

  Frontend/backend        Integration delays or   Share schemas, status
  contract mismatch       broken dashboard        values, and example
                          actions.                payloads early.

  SQLite concurrency or   Write contention or     Keep MVP usage modest;
  deployment limitations  limitations as the      reassess database
                          system grows.           choice if concurrent
                                                  load or deployment
                                                  needs exceed SQLite's
                                                  fit.

  Sensitive data leakage  Credentials or private  Keep secrets
                          network information     server-side, minimise
                          could be exposed.       stored data, mask
                                                  sensitive values, and
                                                  review API
                                                  responses/logs.

  Unclear ownership of    Incidents may remain    Define the runbook/lab
  outcomes                stuck in Fixing or lack outcome callback and an
                          a final result.         escalation path.

  State transitions are   Different modules may   Agree and document a
  ambiguous               interpret statuses      transition table before
                          differently.            implementation.
  -----------------------------------------------------------------------

## 14. Assumptions

-   The team has a shared private GitHub repository and four members
    working on separate responsibilities.
-   The monitoring/lab teammate will provide sample alerts first and
    connect Prometheus/Alertmanager after the intake service works with
    samples.
-   The frontend teammate will consume the workflow service's APIs
    rather than access SQLite directly.
-   The runbook/lab teammate owns device connectivity and approved
    repair steps.
-   This service owns incident intake, tracking, decisions, and
    status/outcome updates.
-   SQLite is sufficient for the initial prototype and demo.
-   The first version can use a small, explicitly agreed set of alert
    types and fields.
-   No repair action is triggered merely because an alert was received.

## 15. Open questions

1.  **Deduplication rule:** Which fields define a matching alert (for
    example, alert name, affected device, labels, and source), and how
    long should an incident remain eligible for repeat grouping?
2.  **Alert payload:** Will the monitoring teammate provide the standard
    Alertmanager webhook payload, a simplified payload, or both? Which
    fields are guaranteed?
3.  **Decision permissions:** For the MVP, is approval available to
    every dashboard user, or should a simple approver identity/role be
    required?
4.  **State transitions:** What exact state should follow Approve,
    Reject, and Pause? Should Reject become a separate terminal state,
    or be represented through decision history while the incident moves
    to Needs attention?
5.  **Outcome integration:** How will the runbook/lab component report
    success or failure to this service, and what evidence is required
    before an incident can be marked Resolved?

## 16. MVP release acceptance checklist

The MVP is ready for integration when all of the following are
demonstrated:

-   [ ] A sample alert can be sent to FastAPI and receives an
    acknowledgement.
-   [ ] Invalid payloads are rejected safely.
-   [ ] A valid alert creates an incident with an ID, summary, device,
    time, and status.
-   [ ] The incident is stored in SQLite and survives a service restart.
-   [ ] Sending the same matching alert again updates the existing
    incident rather than creating a duplicate.
-   [ ] The React dashboard can list incidents and open incident
    details.
-   [ ] Approve, Reject, and Pause decisions update incident state and
    history.
-   [ ] Unclear or unsafe cases become Needs attention without
    triggering repair.
-   [ ] The lab/runbook handoff can report an outcome.
-   [ ] The dashboard displays Resolved or Needs attention with a short
    explanation.
-   [ ] Credentials remain on the backend and are not exposed to the
    browser.

------------------------------------------------------------------------

**Source alignment:** This PRD follows the NerveNet *Network
Self-Healing Agent Framework* and the *Alert and Workflow --- Member 2
Guide*. It keeps the Member 2 boundary explicit: alert intake, incident
tracking, approvals, and status updates are owned here; device
connectivity belongs to the lab member, and approved repair steps belong
to the runbook owner.
