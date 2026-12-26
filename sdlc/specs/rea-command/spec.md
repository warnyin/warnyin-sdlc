# Spec: rea-command

## Purpose
How `/sdlc:rea` answers a question about a built program through the separate REA tool.

## Requirements

### Requirement: One command investigates a built program through REA
The system SHALL install a `/sdlc:rea` command and its playbook, which answers one question about a built
app, site, binary or capture with the third-party tool REA and names the evidence for each claim.

#### Scenario: REA is connected
- WHEN the human gives a target they may examine and a question
- THEN the answer comes with evidence, what is inferred and what was not examined

### Requirement: REA is never bundled or installed by the command
The system SHALL NOT ship REA or install it. When its tools are missing, the command SHALL hand the human
the install steps and stop.

#### Scenario: REA is missing
- WHEN REA's MCP tools are not available
- THEN the human gets the steps for their tool and nothing is downloaded or written

### Requirement: The human answers for the target
The system SHALL ask whether the human owns the target or is authorized to examine it, unless they said so,
and SHALL ask before each step that runs, attaches to, records or drives it.

#### Scenario: no clear yes
- WHEN the answer is anything but a clear yes
- THEN the command stops before any analysis
