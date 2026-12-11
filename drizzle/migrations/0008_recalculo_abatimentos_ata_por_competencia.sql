CREATE TABLE public.competencias_ata (cliente_id uuid NOT NULL REFERENCES public.clientes(id), competencia text NOT NULL, ir_nao_coberta boolean NOT NULL DEFAULT false, PRIMARY KEY(cliente_id, competencia));
ALTER TABLE public.competencias_ata ENABLE ROW LEVEL SECURITY;
CREATE POLICY competencias_ata_select ON public.competencias_ata FOR SELECT TO authenticated USING ((select public.is_admin()) OR public.is_cliente_owner(cliente_id));
CREATE POLICY competencias_ata_insert ON public.competencias_ata FOR INSERT TO authenticated WITH CHECK ((select public.is_admin()));
CREATE POLICY competencias_ata_update ON public.competencias_ata FOR UPDATE TO authenticated USING ((select public.is_admin())) WITH CHECK ((select public.is_admin()));
CREATE POLICY competencias_ata_delete ON public.competencias_ata FOR DELETE TO authenticated USING ((select public.is_admin()));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.competencias_ata TO authenticated;
CREATE OR REPLACE FUNCTION public.recalcular_abatimentos_ata_interno(_cliente_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.clientes%ROWTYPE; r record; v_esperado numeric; v_realizado numeric; v_ajuste numeric; v_saldo numeric; v_inicial_id uuid; v_inicial numeric; v_ajustes integer:=0;
BEGIN
 SELECT * INTO c FROM public.clientes WHERE id=_cliente_id FOR UPDATE;
 IF c.id IS NULL OR NOT c.ata_registrada THEN RETURN jsonb_build_object('ajustes',0); END IF;
 SELECT id,valor INTO v_inicial_id,v_inicial FROM public.movimentacoes_lucros WHERE cliente_id=_cliente_id AND tipo='ENTRADA' AND distribuicao_id IS NULL AND competencia IS NULL AND cliente_origem_id IS NULL AND cliente_destino_id IS NULL ORDER BY created_at DESC,id DESC LIMIT 1;
 SELECT COALESCE(v_inicial,0)+COALESCE(sum(CASE WHEN tipo='ENTRADA' THEN valor ELSE -valor END),0) INTO v_saldo FROM public.movimentacoes_lucros WHERE cliente_id=_cliente_id AND NOT (tipo='ENTRADA' AND distribuicao_id IS NULL AND competencia IS NULL AND cliente_origem_id IS NULL AND cliente_destino_id IS NULL);
 FOR r IN SELECT competencia FROM (SELECT competencia FROM public.distribuicoes WHERE cliente_id=_cliente_id UNION SELECT competencia FROM public.movimentacoes_lucros WHERE cliente_id=_cliente_id AND competencia IS NOT NULL UNION SELECT competencia FROM public.competencias_ata WHERE cliente_id=_cliente_id) q ORDER BY competencia LOOP
  SELECT COALESCE(sum(greatest(x.total-50000,0)),0) INTO v_esperado FROM (SELECT i.socio_id,sum(i.valor) total FROM public.distribuicao_itens i JOIN public.distribuicoes d ON d.id=i.distribuicao_id JOIN public.socios s ON s.id=i.socio_id WHERE d.cliente_id=_cliente_id AND d.competencia=r.competencia AND d.status<>'CANCELADA' AND COALESCE(s.tipo_pessoa,'PF')='PF' GROUP BY i.socio_id) x;
  IF EXISTS(SELECT 1 FROM public.competencias_ata WHERE cliente_id=_cliente_id AND competencia=r.competencia AND ir_nao_coberta) THEN v_esperado:=0; END IF;
  SELECT COALESCE(sum(CASE WHEN tipo='SAIDA' THEN valor ELSE -valor END),0) INTO v_realizado FROM public.movimentacoes_lucros WHERE cliente_id=_cliente_id AND competencia=r.competencia AND cliente_origem_id IS NULL AND cliente_destino_id IS NULL;
  v_ajuste:=round(v_esperado-v_realizado,2);
  IF v_ajuste<>0 THEN
   INSERT INTO public.movimentacoes_lucros(cliente_id,tipo,valor,saldo_anterior,saldo_posterior,descricao,competencia) VALUES (_cliente_id,CASE WHEN v_ajuste>0 THEN 'SAIDA' ELSE 'ENTRADA' END,abs(v_ajuste),v_saldo,v_saldo-v_ajuste,'Ajuste de recálculo - competência '||r.competencia,r.competencia);
   v_saldo:=v_saldo-v_ajuste; v_ajustes:=v_ajustes+1;
  END IF;
 END LOOP;
 UPDATE public.clientes SET saldo_lucros_acumulados=v_saldo WHERE id=_cliente_id;
 RETURN jsonb_build_object('ajustes',v_ajustes,'saldo',v_saldo,'saldo_extrato',v_saldo,'divergente',false);
END; $$;
REVOKE ALL ON FUNCTION public.recalcular_abatimentos_ata_interno(uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.recalcular_abatimentos_ata(_cliente_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF NOT public.is_admin() THEN RAISE EXCEPTION 'Acesso negado'; END IF; RETURN public.recalcular_abatimentos_ata_interno(_cliente_id); END; $$;
REVOKE ALL ON FUNCTION public.recalcular_abatimentos_ata(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.recalcular_abatimentos_ata(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.reconciliar_abatimento_lucros(_cliente_id uuid,_competencia text,_distribuicao_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN PERFORM public.recalcular_abatimentos_ata_interno(_cliente_id); END; $$;
REVOKE ALL ON FUNCTION public.reconciliar_abatimento_lucros(uuid,text,uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.reconciliar_saldo_ata_cliente(_cliente_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF NOT public.is_admin() THEN RAISE EXCEPTION 'Acesso negado'; END IF; PERFORM public.recalcular_abatimentos_ata_interno(_cliente_id); END; $$;
CREATE OR REPLACE FUNCTION public.abater_saldo_lucros_na_aprovacao() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN
 IF OLD.status IS DISTINCT FROM NEW.status OR OLD.competencia IS DISTINCT FROM NEW.competencia OR OLD.cliente_id IS DISTINCT FROM NEW.cliente_id OR OLD.valor_total IS DISTINCT FROM NEW.valor_total THEN
 PERFORM public.recalcular_abatimentos_ata_interno(OLD.cliente_id);
 IF OLD.cliente_id IS DISTINCT FROM NEW.cliente_id THEN PERFORM public.recalcular_abatimentos_ata_interno(NEW.cliente_id); END IF;
 END IF; RETURN NEW; END; $$;
CREATE OR REPLACE FUNCTION public.reconciliar_abatimento_on_item() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE v_cliente uuid; BEGIN
 IF TG_OP IN ('UPDATE','DELETE') THEN SELECT cliente_id INTO v_cliente FROM public.distribuicoes WHERE id=OLD.distribuicao_id; IF v_cliente IS NOT NULL THEN PERFORM public.recalcular_abatimentos_ata_interno(v_cliente); END IF; END IF;
 IF TG_OP IN ('INSERT','UPDATE') THEN SELECT cliente_id INTO v_cliente FROM public.distribuicoes WHERE id=NEW.distribuicao_id; IF v_cliente IS NOT NULL THEN PERFORM public.recalcular_abatimentos_ata_interno(v_cliente); END IF; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW; END; $$;
CREATE FUNCTION public.recalcular_ata_apos_exclusao_distribuicao() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN PERFORM public.recalcular_abatimentos_ata_interno(OLD.cliente_id); RETURN OLD; END; $$;
CREATE TRIGGER trg_recalcular_ata_exclusao AFTER DELETE ON public.distribuicoes FOR EACH ROW EXECUTE FUNCTION public.recalcular_ata_apos_exclusao_distribuicao();
CREATE FUNCTION public.recalcular_ata_apos_marcacao() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF TG_OP='DELETE' THEN PERFORM public.recalcular_abatimentos_ata_interno(OLD.cliente_id); RETURN OLD; END IF; PERFORM public.recalcular_abatimentos_ata_interno(NEW.cliente_id); RETURN NEW; END; $$;
CREATE TRIGGER trg_recalcular_ata_marcacao AFTER INSERT OR UPDATE OR DELETE ON public.competencias_ata FOR EACH ROW EXECUTE FUNCTION public.recalcular_ata_apos_marcacao();
REVOKE ALL ON FUNCTION public.recalcular_ata_apos_marcacao(),public.recalcular_ata_apos_exclusao_distribuicao(),public.abater_saldo_lucros_na_aprovacao(),public.reconciliar_abatimento_on_item() FROM PUBLIC,anon,authenticated;