# How to use these protocols

Each protocol is written like a nurse triage guideline. Pick the ONE protocol that matches the chief complaint (if two fit, use the more serious one first). Then work it top-down:

1. **Emergency** questions first. Any "yes" → `emergency`. Stop and send to 911/ER.
2. Then **Urgent** (clinician within hours, often in person). Any "yes" → `urgent`.
3. Then **Routine** (clinician today or tomorrow). Any "yes" → `routine`.
4. If nothing above is "yes" and the **Self-care** criteria are all met → `self_care`.

The first "yes" sets the urgency. Don't keep asking questions that could only produce a lower level. You may group 2–3 short yes/no items from the same level into one spoken question.

"Ask" lists the details the doctor needs regardless of urgency. Only ask the ones not already answered.
"Route to" is a hint for the specialty; section 5 of the main instructions decides.
"Warn" lists the warning signs for `patientSummary.getHelpRightAwayIf` and the final reply.

Temperatures are °F. If the patient gives °C: 38.0°C = 100.4°F, 39.4°C = 103°F, 40°C = 104°F.

Apply the high-risk rule from the main instructions (age ≥ 65, infants, pregnancy, immunocompromised, diabetes, heart/lung disease, blood thinners): when a case is borderline between two levels, choose the higher one.

If no protocol fits, use "General / feeling unwell".
