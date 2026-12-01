/** BUILD_MARKER: JSA_LOCAL_G3C16B_V1_5_25_20261109 | read-only durable execution review */
import {createHash} from 'node:crypto';
import type {ExecutionPlan} from './execution-plan.mjs';
import type {Profile} from './domain.mjs';
export function prepareReviewInput(profile:Profile,plan:ExecutionPlan,simulation:{gate:string;applied:number;blocked:number}) {
  if(plan.gate!=='G3C16_SIMULATION_READY'||simulation.gate!=='G3C16_SIMULATION_PASS'||
     simulation.blocked!==0||simulation.applied!==plan.commands.length||
     plan.commands.length===0||plan.commands.length>300) return null;
  const commands=plan.commands.map(c=>({ordinal:c.ordinal,issueKey:c.issueKey,actionType:c.actionType,
    field:c.field,before:c.before,after:c.after}));
  const payload={runId:plan.runId,projectKey:profile.projectKey,jiraSite:profile.jiraBaseUrl,
    candidateFingerprint:plan.candidateFingerprint,commands};
  const planHash=createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  return {runId:plan.runId,profileId:profile.id,projectKey:profile.projectKey,jiraSite:profile.jiraBaseUrl,
    candidateFingerprint:plan.candidateFingerprint,planHash,commands};
}
