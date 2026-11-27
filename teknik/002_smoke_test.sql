-- Kör manuellt efter 001 i Supabase SQL Editor. Endast testläge, ROLLBACK på slutet.
-- Ger fel om invariant bryts. Inga verkliga röster eller hemligheter.
BEGIN;
DO $$ BEGIN
 IF has_table_privilege('anon','public.bj_votes','SELECT') OR has_table_privilege('authenticated','public.bj_role_claims','SELECT') OR has_function_privilege('anon','public.bj_claim(uuid,bigint,text,text)','EXECUTE') OR has_function_privilege('authenticated','public.bj_reveal_final(uuid,bigint)','EXECUTE') THEN RAISE EXCEPTION 'Unexpected client permission'; END IF;
END $$;
SET LOCAL ROLE service_role;
DO $$
DECLARE g uuid; ver bigint; oldver bigint; r uuid; rr uuid; a text[]; t jsonb; h1 text:=repeat('a',64); h2 text:=repeat('b',64); h3 text:=repeat('c',64);
BEGIN
 SELECT id,generation INTO g,ver FROM public.bj_game_state WHERE mode='test';
 ver:=public.bj_reset_game(g,ver);
 PERFORM public.bj_claim(g,ver,'role-01',h1); PERFORM public.bj_claim(g,ver,'role-02',h2);
 BEGIN PERFORM public.bj_claim(g,ver,'role-01',h3); RAISE EXCEPTION 'EXPECTED ROLE_TAKEN'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'ROLE_TAKEN' THEN RAISE; END IF; END;
 BEGIN PERFORM public.bj_claim(g,ver,'role-03',h1); RAISE EXCEPTION 'EXPECTED ALREADY_CLAIMED'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'ALREADY_CLAIMED' THEN RAISE; END IF; END;
 PERFORM public.bj_set_clue(g,ver,'L10',true); PERFORM public.bj_set_clue(g,ver,'L10',false);
 IF EXISTS(SELECT 1 FROM public.bj_clue_status WHERE game_id=g AND revealed) THEN RAISE EXCEPTION 'hide failed'; END IF;
 SELECT array_agg('role-'||lpad(i::text,2,'0') ORDER BY i) INTO a FROM generate_series(1,13)i;
 r:=public.bj_open_round(g,ver,a);
 BEGIN PERFORM public.bj_cast_vote(g,ver,r,h1,ARRAY['role-01']); RAISE EXCEPTION 'EXPECTED INVALID_BALLOT'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'INVALID_BALLOT' THEN RAISE; END IF; END;
 BEGIN PERFORM public.bj_cast_vote(g,ver,r,h1,ARRAY['role-03','role-03']); RAISE EXCEPTION 'EXPECTED INVALID_BALLOT'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'INVALID_BALLOT' THEN RAISE; END IF; END;
 IF public.bj_cast_vote(g,ver,r,h1,ARRAY['role-03','role-04'])<>'accepted' THEN RAISE EXCEPTION 'vote not accepted'; END IF;
 IF public.bj_cast_vote(g,ver,r,h1,ARRAY['role-04','role-03'])<>'already_accepted' THEN RAISE EXCEPTION 'idempotency failed'; END IF;
 BEGIN PERFORM public.bj_cast_vote(g,ver,r,h1,ARRAY['role-06']); RAISE EXCEPTION 'EXPECTED BALLOT_LOCKED'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'BALLOT_LOCKED' THEN RAISE; END IF; END;
 BEGIN PERFORM public.bj_close_round(g,ver,r); RAISE EXCEPTION 'EXPECTED PENDING_VOTES'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'PENDING_VOTES' THEN RAISE; END IF; END;
 PERFORM public.bj_release_role(g,ver,'role-01'); PERFORM public.bj_claim(g,ver,'role-01',h3);
 BEGIN PERFORM public.bj_cast_vote(g,ver,r,h3,ARRAY['role-06']); RAISE EXCEPTION 'EXPECTED BALLOT_LOCKED'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'BALLOT_LOCKED' THEN RAISE; END IF; END;
 PERFORM public.bj_cast_vote(g,ver,r,h2,ARRAY['role-03','role-04']);
 t:=public.bj_tally(g,r);
 IF (t->>'submitted')::int<>2 OR (t->'counts'->0->>'count')::int<>2 OR (t->'counts'->1->>'count')::int<>2 THEN RAISE EXCEPTION 'tally wrong: %',t; END IF;
 PERFORM public.bj_close_round(g,ver,r); PERFORM public.bj_publish_round(g,ver,r);
 rr:=public.bj_open_round(g,ver,ARRAY['role-03','role-04']);
 PERFORM public.bj_cast_vote(g,ver,rr,h3,ARRAY['role-03']); PERFORM public.bj_cast_vote(g,ver,rr,h2,ARRAY['role-04']);
 PERFORM public.bj_close_round(g,ver,rr);
 BEGIN PERFORM public.bj_reveal_final(g,ver); RAISE EXCEPTION 'EXPECTED FINAL_NOT_LOCKED'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'FINAL_NOT_LOCKED' THEN RAISE; END IF; END;
 PERFORM public.bj_lock_accusation(g,ver,ARRAY['role-03','role-04']); PERFORM public.bj_reveal_final(g,ver);
 oldver:=ver; ver:=public.bj_reset_game(g,ver);
 IF ver<>oldver+1 OR EXISTS(SELECT 1 FROM public.bj_votes WHERE game_id=g) THEN RAISE EXCEPTION 'reset failed'; END IF;
 BEGIN PERFORM public.bj_claim(g,oldver,'role-01',h1); RAISE EXCEPTION 'EXPECTED STALE_SESSION'; EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'STALE_SESSION' THEN RAISE; END IF; END;
 RAISE NOTICE 'BJALLERHOLM SQL smoke tests passed (will roll back)';
END $$;
ROLLBACK;
