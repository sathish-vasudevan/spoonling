import "server-only";
import type { PoolClient } from "pg";
import { mergeBetaEvidence, mergePreferenceScore } from "@/src/core/identity/merge-learning";

export type AuthIdentity = {
  authUserId: string;
  displayName: string | null;
  email: string | null;
};

async function mergeLearning(client: PoolClient, fromProfileId: string, toProfileId: string) {
  const { rows } = await client.query(
    `select * from profile_meal_learning where profile_id=$1 for update`, [fromProfileId],
  );
  for (const source of rows) {
    const target = await client.query(
      `select * from profile_meal_learning where profile_id=$1 and base_id=$2
       and learning_scope=$3 and coalesce(side_id,'00000000-0000-0000-0000-000000000000'::uuid)=
         coalesce($4::uuid,'00000000-0000-0000-0000-000000000000'::uuid) for update`,
      [toProfileId, source.base_id, source.learning_scope, source.side_id],
    );
    if (!target.rows[0]) {
      await client.query(`update profile_meal_learning set profile_id=$2,updated_at=now() where learning_id=$1`,
        [source.learning_id, toProfileId]);
      continue;
    }
    const existing = target.rows[0];
    const evidence = mergeBetaEvidence(
      { alpha:Number(existing.alpha),beta:Number(existing.beta),positiveCount:existing.positive_count,
        negativeCount:existing.negative_count,shownCount:existing.shown_count },
      { alpha:Number(source.alpha),beta:Number(source.beta),positiveCount:source.positive_count,
        negativeCount:source.negative_count,shownCount:source.shown_count },
    );
    await client.query(
      `update profile_meal_learning set alpha=$2,beta=$3,positive_count=$4,negative_count=$5,
       shown_count=$6,confidence_score=greatest(confidence_score,$7),
       last_event_at=greatest(last_event_at,$8),last_positive_at=greatest(last_positive_at,$9),
       last_negative_at=greatest(last_negative_at,$10),learning_version=greatest(learning_version,$11),updated_at=now()
       where learning_id=$1`,
      [existing.learning_id, evidence.alpha,evidence.beta,evidence.positiveCount,evidence.negativeCount,
        evidence.shownCount, source.confidence_score, source.last_event_at,
        source.last_positive_at, source.last_negative_at, source.learning_version],
    );
    await client.query(`delete from profile_meal_learning where learning_id=$1`, [source.learning_id]);
  }
}

async function mergeCuisinePreferences(client: PoolClient, fromProfileId: string, toProfileId: string) {
  const { rows } = await client.query(`select * from profile_cuisine_preference where profile_id=$1 for update`, [fromProfileId]);
  for (const source of rows) {
    const target = await client.query(
      `select * from profile_cuisine_preference where profile_id=$1 and cuisine_id=$2 for update`,
      [toProfileId, source.cuisine_id],
    );
    if (!target.rows[0]) {
      await client.query(`update profile_cuisine_preference set profile_id=$2,updated_at=now() where preference_id=$1`,
        [source.preference_id, toProfileId]);
      continue;
    }
    const existing = target.rows[0];
    const existingEvidence = existing.selected_count + existing.shown_count + existing.accepted_count + existing.rejected_count;
    const sourceEvidence = source.selected_count + source.shown_count + source.accepted_count + source.rejected_count;
    const preferenceScore = mergePreferenceScore(Number(existing.preference_score),existingEvidence,
      Number(source.preference_score),sourceEvidence);
    await client.query(
      `update profile_cuisine_preference set selected_count=$2,shown_count=$3,accepted_count=$4,rejected_count=$5,
       preference_score=$6,confidence_score=greatest(confidence_score,$7),
       last_selected_at=greatest(last_selected_at,$8),last_positive_at=greatest(last_positive_at,$9),
       last_negative_at=greatest(last_negative_at,$10),learning_version=greatest(learning_version,$11),updated_at=now()
       where preference_id=$1`,
      [existing.preference_id, existing.selected_count + source.selected_count,
        existing.shown_count + source.shown_count, existing.accepted_count + source.accepted_count,
        existing.rejected_count + source.rejected_count, preferenceScore, source.confidence_score,
        source.last_selected_at, source.last_positive_at, source.last_negative_at, source.learning_version],
    );
    await client.query(`delete from profile_cuisine_preference where preference_id=$1`, [source.preference_id]);
  }
}

async function reassignProfileReferences(client: PoolClient, fromProfileId: string, toProfileId: string) {
  for (const table of ["anonymous_sessions", "meal_recommendation", "meal_history_log", "meal_interaction_log",
    "consent_log", "privacy_request"]) {
    await client.query(`update ${table} set profile_id=$2 where profile_id=$1`, [fromProfileId, toProfileId]);
  }
  await client.query(`update recommendation_model_config set created_by_profile_id=$2 where created_by_profile_id=$1`, [fromProfileId, toProfileId]);
  await client.query(`update admin_data_review_queue set submitted_by_profile_id=$2 where submitted_by_profile_id=$1`, [fromProfileId, toProfileId]);
  await client.query(`update admin_data_review_queue set reviewed_by_profile_id=$2 where reviewed_by_profile_id=$1`, [fromProfileId, toProfileId]);
  await client.query(`update audit_log set performed_by_profile_id=$2 where performed_by_profile_id=$1`, [fromProfileId, toProfileId]);
}

export async function linkOrMergeAuthenticatedProfile(
  client: PoolClient,
  identity: AuthIdentity,
  anonymousSessionToken: string | null,
): Promise<{ profileId: string; outcome: "LINKED" | "MERGED" | "RESOLVED" | "CREATED" }> {
  await client.query(`select pg_advisory_xact_lock(hashtext($1))`, [identity.authUserId]);
  const canonicalResult = await client.query(
    `select profile_id from app_profile where auth_user_id=$1 for update`, [identity.authUserId],
  );
  const anonymousResult = anonymousSessionToken
    ? await client.query(
        `select p.profile_id,p.auth_user_id from anonymous_sessions s join app_profile p on p.profile_id=s.profile_id
         where s.session_token=$1 for update`, [anonymousSessionToken],
      )
    : { rows: [] };
  const canonicalProfileId = canonicalResult.rows[0]?.profile_id as string | undefined;
  const anonymous = anonymousResult.rows[0] as { profile_id: string; auth_user_id: string | null } | undefined;

  if (!canonicalProfileId && anonymous && !anonymous.auth_user_id) {
    await client.query(
      `update app_profile set auth_user_id=$2,is_anonymous=false,display_name=coalesce(display_name,$3),
       primary_email=coalesce(primary_email,$4),updated_at=now() where profile_id=$1`,
      [anonymous.profile_id, identity.authUserId, identity.displayName, identity.email],
    );
    return { profileId: anonymous.profile_id, outcome: "LINKED" };
  }

  if (!canonicalProfileId) {
    const created = await client.query(
      `insert into app_profile(auth_user_id,display_name,primary_email,is_anonymous)
       values($1,$2,$3,false) returning profile_id`,
      [identity.authUserId, identity.displayName, identity.email],
    );
    return { profileId: created.rows[0].profile_id, outcome: "CREATED" };
  }

  if (anonymous && anonymous.profile_id !== canonicalProfileId && !anonymous.auth_user_id) {
    await mergeLearning(client, anonymous.profile_id, canonicalProfileId);
    await mergeCuisinePreferences(client, anonymous.profile_id, canonicalProfileId);
    await reassignProfileReferences(client, anonymous.profile_id, canonicalProfileId);
    await client.query(`delete from app_profile where profile_id=$1`, [anonymous.profile_id]);
    return { profileId: canonicalProfileId, outcome: "MERGED" };
  }

  await client.query(
    `update app_profile set display_name=coalesce(display_name,$2),primary_email=coalesce(primary_email,$3),
     is_anonymous=false,updated_at=now() where profile_id=$1`,
    [canonicalProfileId, identity.displayName, identity.email],
  );
  return { profileId: canonicalProfileId, outcome: "RESOLVED" };
}
