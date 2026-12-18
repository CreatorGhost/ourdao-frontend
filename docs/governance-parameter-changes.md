# Governance: Proposing DAO Parameter Changes

## Overview

DAO members can propose changes to key governance parameters (interest rate, voting period, consensus threshold, etc.) through the standard governance process. This document explains the expected process and norms for proposing a parameter-change proposal.

## What is a Parameter Change Proposal?

A parameter change proposal is a governance proposal that seeks to modify one or more of the DAO's configurable parameters. Common parameters include:

- **Interest rates**: The rate charged on loans
- **Voting period**: Duration members have to vote on proposals
- **Consensus threshold**: Percentage of votes needed to pass a proposal
- **Membership contribution**: Fee required to join the DAO
- **Max loan-to-treasury ratio**: Maximum loan size relative to treasury balance
- **Staking parameters**: Rules governing voting weight and staking rewards

## Creating a Parameter Change Proposal

### Required Information

A well-formed parameter change proposal should include:

1. **Parameter Name**: Which specific parameter(s) you're proposing to change
2. **Current Value**: The parameter's existing value
3. **Proposed Value**: The new value you're advocating for
4. **Rationale**: Clear explanation of why this change benefits the DAO
5. **Impact Analysis**: How this change affects members, treasury, and operations
6. **Supporting Data**: Evidence, calculations, or examples supporting your proposal
7. **Implementation Timeline**: When the change should take effect if approved

### Expected Format

```
Title: [ACTION] Change [Parameter Name] from [Current] to [Proposed]

Summary:
Brief one-paragraph overview of the change and its purpose.

Current State:
- Parameter: [Name]
- Current Value: [Value]
- Context: Why it was set this way initially

Proposed Change:
- New Value: [Value]
- Effective Date: [When it takes effect]

Rationale:
Detailed explanation of why this change is needed. Include:
- Problem the current value creates
- How the new value solves it
- Alternative values considered
- Trade-offs involved

Impact Assessment:
- Member Impact: How members are affected
- Treasury Impact: Financial implications
- Operational Impact: Changes to workflows or processes
- Risk Analysis: Potential downsides or risks

Supporting Evidence:
- Data, calculations, or historical examples
- Comparison to similar DAOs
- Simulation results (if applicable)

Discussion Period:
Proposal author commits to monitoring comments and responding to questions
for at least [N] days before calling for a vote.
```

### Discussion Norms

Before submitting your proposal for a vote:

1. **Share Early**: Post a draft in community channels for feedback
2. **Respond to Questions**: Address concerns and clarify details
3. **Iterate**: Update your proposal based on community input
4. **Allow Time**: Give members adequate time to review (recommended minimum: 3-7 days)
5. **Summarize Feedback**: Document key concerns and how you addressed them

## Submitting Your Proposal

Once your proposal is ready:

1. Navigate to [/governance/create](/governance/create)
2. Select "Parameter Change" as the proposal type (or use the general proposal form)
3. Fill in the required fields with the information outlined above
4. Attach any supporting documents or data
5. Review and submit

## Voting Process

Parameter change proposals follow the standard DAO voting process:

1. **Voting Period**: Members vote during the configured voting period
2. **Voting Weight**: Votes are weighted by staking amount (1 base + up to 5 bonus votes)
3. **Consensus Threshold**: Proposal passes if it exceeds the consensus threshold
4. **Execution**: Approved changes are implemented by DAO admins

See [README.md](/README.md) for more details on the voting process.

## Admin Implementation

Once a parameter change proposal passes:

1. **Verification**: Admins verify the proposal passed legitimately
2. **Timelock** (if applicable): Changes may be subject to a timelock period
3. **Execution**: Admins execute the parameter change via the admin interface
4. **Announcement**: The change is announced to all members
5. **Monitoring**: The DAO monitors the impact of the change

## Examples

### Example 1: Lowering Interest Rate

```
Title: [PROPOSAL] Reduce Loan Interest Rate from 5% to 3.5% APR

Summary:
Propose lowering the standard loan interest rate to increase loan accessibility
while maintaining treasury sustainability.

Current State:
- Parameter: Base Loan Interest Rate
- Current Value: 5% APR
- Set at DAO inception to ensure conservative treasury growth

Proposed Change:
- New Value: 3.5% APR
- Effective Date: Immediately upon approval

Rationale:
Current 5% rate was set conservatively at launch. After 6 months of operation,
our treasury has grown 40% beyond projections. Lowering rates will:
- Make loans more accessible to members
- Increase loan volume, actually increasing total interest collected
- Remain above our 2% sustainability floor

Historical data shows average loan volume of 50 units/month. At 3.5%, we expect
volume to increase to 75 units/month, netting higher total interest despite the
lower rate.

[... continue with full proposal ...]
```

### Example 2: Extending Voting Period

```
Title: [PROPOSAL] Extend Voting Period from 7 to 14 Days

Summary:
Extend the voting period to give members more time to review proposals and
cast informed votes.

Current State:
- Parameter: Voting Period
- Current Value: 7 days
- Many members report insufficient time to review complex proposals

[... continue with full proposal ...]
```

## Tips for Success

- **Be Specific**: Vague proposals are harder to evaluate
- **Show Your Work**: Include calculations and data
- **Acknowledge Tradeoffs**: No change is perfect; show you've considered downsides
- **Build Consensus**: Work with other members to refine your proposal
- **Stay Engaged**: Monitor the discussion and respond to feedback
- **Be Patient**: Good governance takes time

## Questions?

- Review existing parameter change proposals for examples
- Ask questions in community channels before submitting
- Consult with experienced members or admins for guidance
- Refer to [CONTRIBUTING.md](/CONTRIBUTING.md) for general contribution guidelines

## Related Resources

- [DAO Governance Overview](/governance)
- [Proposal Creation Form](/governance/create)
- [Admin Documentation](/admin) (for admins implementing approved changes)
- [README.md](/README.md) - Full feature and architecture documentation
