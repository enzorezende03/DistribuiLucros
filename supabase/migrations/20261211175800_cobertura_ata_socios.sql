ALTER TABLE public.competencias_ata ADD COLUMN automatica boolean NOT NULL DEFAULT false;
ALTER TABLE public.clientes ADD COLUMN cobertura_ata_manual boolean NOT NULL DEFAULT false;
ALTER TABLE public.tarefas_ir ADD COLUMN total_distribuido numeric, ADD COLUMN valor_ir numeric, ADD COLUMN vencimento date, ADD COLUMN origem_cobertura_ata boolean NOT NULL DEFAULT false, ADD COLUMN dispensada_cobertura boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX tarefas_ir_ata_socio_mes_idx ON public.tarefas_ir(cliente_id,socio_id,competencia) WHERE origem_cobertura_ata;
CREATE INDEX tarefas_ir_alerta_idx ON public.tarefas_ir(alerta_id);
CREATE INDEX tarefas_ir_socio_idx ON public.tarefas_ir(socio_id);
CREATE TABLE public.coberturas_ata_socios(cliente_id uuid NOT NULL REFERENCES public.clientes(id), socio_id uuid NOT NULL REFERENCES public.socios(id), competencia text NOT NULL, coberta boolean NOT NULL DEFAULT false, manual boolean NOT NULL DEFAULT false, PRIMARY KEY(cliente_id,socio_id,competencia));
CREATE INDEX coberturas_ata_socios_socio_idx ON public.coberturas_ata_socios(socio_id);
GRANT SELECT ON public.coberturas_ata_socios TO authenticated;
GRANT ALL ON public.coberturas_ata_socios TO service_role;
ALTER TABLE public.coberturas_ata_socios ENABLE ROW LEVEL SECURITY;
CREATE POLICY coberturas_ata_socios_select ON public.coberturas_ata_socios FOR SELECT TO authenticated USING ((select public.is_admin()) OR public.is_cliente_owner(cliente_id));
CREATE TABLE public.cobertura_ata_historico(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),cliente_id uuid NOT NULL REFERENCES public.clientes(id),socio_id uuid NOT NULL REFERENCES public.socios(id),competencia text NOT NULL,coberta_anterior boolean NOT NULL,coberta_nova boolean NOT NULL,motivo text NOT NULL,usuario_id uuid,created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX cobertura_ata_historico_cliente_idx ON public.cobertura_ata_historico(cliente_id,created_at DESC);
CREATE INDEX cobertura_ata_historico_socio_idx ON public.cobertura_ata_historico(socio_id);
GRANT SELECT ON public.cobertura_ata_historico TO authenticated;
GRANT ALL ON public.cobertura_ata_historico TO service_role;
ALTER TABLE public.cobertura_ata_historico ENABLE ROW LEVEL SECURITY;
CREATE POLICY cobertura_ata_historico_select ON public.cobertura_ata_historico FOR SELECT TO authenticated USING ((select public.is_admin()) OR public.is_cliente_owner(cliente_id));
GRANT ALL ON public.competencias_ata TO service_role;

CREATE FUNCTION public.vencimento_ir_competencia(_competencia text) RETURNS date LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE d date;
BEGIN
 IF _competencia !~ '^\d{4}-(0[1-9]|1[0-2])$' THEN RAISE EXCEPTION 'Competência inválida'; END IF;
 d:=(to_date(_competencia||'-01','YYYY-MM-DD')+interval '2 months'-interval '1 day')::date;
 -- Weekends and national fixed-date holidays; municipal/state holidays are not included.
 WHILE extract(isodow FROM d)>5 OR to_char(d,'MM-DD') IN ('01-01','04-21','05-01','09-07','10-12','11-02','11-15','11-20','12-25') LOOP d:=d-1; END LOOP;
 RETURN d;
END; $$;

CREATE FUNCTION public.excedentes_ata_socios(_cliente_id uuid) RETURNS TABLE(socio_id uuid,competencia text,total_distribuido numeric,excedente numeric) LANGUAGE sql STABLE SET search_path=public AS $$
 SELECT i.socio_id,d.competencia,sum(i.valor),greatest(sum(i.valor)-50000,0) FROM public.distribuicao_itens i JOIN public.distribuicoes d ON d.id=i.distribuicao_id JOIN public.socios s ON s.id=i.socio_id WHERE d.cliente_id=_cliente_id AND d.status<>'CANCELADA' AND coalesce(s.tipo_pessoa,'PF')='PF' GROUP BY i.socio_id,d.competencia HAVING sum(i.valor)>50000;
$$;
CREATE FUNCTION public.saldo_base_cobertura_ata(_cliente_id uuid) RETURNS numeric LANGUAGE sql STABLE SET search_path=public AS $$
 SELECT coalesce((SELECT m.valor FROM public.movimentacoes_lucros m WHERE m.cliente_id=_cliente_id AND m.tipo='ENTRADA' AND m.distribuicao_id IS NULL AND m.competencia IS NULL AND m.cliente_origem_id IS NULL AND m.cliente_destino_id IS NULL ORDER BY m.created_at DESC,m.id DESC LIMIT 1),0)+coalesce((SELECT sum(CASE WHEN m.tipo='ENTRADA' THEN m.valor ELSE -m.valor END) FROM public.movimentacoes_lucros m WHERE m.cliente_id=_cliente_id AND (m.cliente_origem_id IS NOT NULL OR m.cliente_destino_id IS NOT NULL OR (m.tipo='SAIDA' AND m.competencia IS NULL AND m.distribuicao_id IS NULL))),0);
$$;
REVOKE ALL ON FUNCTION public.excedentes_ata_socios(uuid),public.saldo_base_cobertura_ata(uuid) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.sincronizar_ir_cobertura_ata(_cliente_id uuid,_socio_id uuid,_competencia text,_total numeric,_coberta boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_alerta uuid; v_motivo text;
BEGIN
 v_motivo:=CASE WHEN _coberta THEN 'Coberto por saldo da ata' ELSE 'IR devido - recolhimento via Tarefas IR' END;
 SELECT id INTO v_alerta FROM public.alertas WHERE cliente_id=_cliente_id AND socio_id=_socio_id AND competencia=_competencia AND tipo='ALERTA_50K' ORDER BY created_at DESC,id DESC LIMIT 1;
 IF v_alerta IS NULL THEN INSERT INTO public.alertas(cliente_id,socio_id,competencia,tipo,descricao,resolvido) VALUES(_cliente_id,_socio_id,_competencia,'ALERTA_50K','Total distribuído: R$ '||_total||' | Excedente: R$ '||greatest(_total-50000,0),true) RETURNING id INTO v_alerta; END IF;
 UPDATE public.alertas SET resolvido=true,resolucao_tipo=CASE WHEN _coberta THEN 'COBERTO_ATA' ELSE 'GERAR_GUIA_IR' END,resolucao_justificativa=v_motivo,resolucao_data=now() WHERE cliente_id=_cliente_id AND socio_id=_socio_id AND competencia=_competencia AND tipo='ALERTA_50K';
 IF _coberta THEN
  UPDATE public.tarefas_ir SET dispensada_cobertura=true,observacao=concat_ws(' | ',observacao,'Coberto por saldo da ata') WHERE cliente_id=_cliente_id AND socio_id=_socio_id AND competencia=_competencia AND origem_cobertura_ata AND NOT dispensada_cobertura;
 ELSE
  INSERT INTO public.tarefas_ir(alerta_id,cliente_id,socio_id,competencia,descricao,total_distribuido,valor_ir,vencimento,origem_cobertura_ata,dispensada_cobertura) VALUES(v_alerta,_cliente_id,_socio_id,_competencia,v_motivo,_total,round(_total*0.10,2),public.vencimento_ir_competencia(_competencia),true,false)
  ON CONFLICT(cliente_id,socio_id,competencia) WHERE origem_cobertura_ata DO UPDATE SET alerta_id=excluded.alerta_id,total_distribuido=excluded.total_distribuido,valor_ir=excluded.valor_ir,vencimento=excluded.vencimento,dispensada_cobertura=false;
 END IF;
END; $$;
REVOKE ALL ON FUNCTION public.sincronizar_ir_cobertura_ata(uuid,uuid,text,numeric,boolean) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.recalcular_abatimentos_ata_interno(_cliente_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.clientes%ROWTYPE; r record; v_base numeric; v_restante numeric; v_saldo numeric; v_alvos jsonb:='{}'; v_ajuste numeric; v_ajustes integer:=0; v_coberta boolean; v_flag text; v_motivo text;
BEGIN
 SELECT * INTO c FROM public.clientes WHERE id=_cliente_id FOR UPDATE;
 IF c.id IS NULL OR NOT c.ata_registrada THEN RETURN jsonb_build_object('ajustes',0); END IF;
 v_flag:=current_setting('app.ata_recalculando',true); PERFORM set_config('app.ata_recalculando','true',true);
 v_motivo:=nullif(current_setting('app.ata_motivo',true),'');
 v_base:=public.saldo_base_cobertura_ata(_cliente_id); v_restante:=v_base;
 SELECT v_base-coalesce(sum(CASE WHEN tipo='SAIDA' THEN valor ELSE -valor END),0) INTO v_saldo FROM public.movimentacoes_lucros WHERE cliente_id=_cliente_id AND (competencia IS NOT NULL OR distribuicao_id IS NOT NULL) AND cliente_origem_id IS NULL AND cliente_destino_id IS NULL;
 FOR r IN SELECT e.*,coalesce(cs.coberta,false) escolhida,coalesce(cs.manual,false) manual FROM public.excedentes_ata_socios(_cliente_id) e LEFT JOIN public.coberturas_ata_socios cs ON cs.cliente_id=_cliente_id AND cs.socio_id=e.socio_id AND cs.competencia=e.competencia ORDER BY e.competencia,e.socio_id LOOP
  v_coberta:= (NOT c.cobertura_ata_manual OR (r.escolhida AND r.manual)) AND r.excedente<=v_restante;
  IF NOT c.cobertura_ata_manual AND EXISTS(SELECT 1 FROM public.competencias_ata WHERE cliente_id=_cliente_id AND competencia=r.competencia AND ir_nao_coberta AND NOT automatica) THEN v_coberta:=false; END IF;
  IF v_coberta THEN v_restante:=v_restante-r.excedente; v_alvos:=jsonb_set(v_alvos,ARRAY[r.competencia],to_jsonb(coalesce((v_alvos->>r.competencia)::numeric,0)+r.excedente)); END IF;
  INSERT INTO public.coberturas_ata_socios(cliente_id,socio_id,competencia,coberta,manual) VALUES(_cliente_id,r.socio_id,r.competencia,v_coberta,c.cobertura_ata_manual) ON CONFLICT(cliente_id,socio_id,competencia) DO UPDATE SET coberta=excluded.coberta,manual=excluded.manual;
  PERFORM public.sincronizar_ir_cobertura_ata(_cliente_id,r.socio_id,r.competencia,r.total_distribuido,v_coberta);
 END LOOP;
 -- Mirror the legacy month marker only when no partner of the month is covered.
 INSERT INTO public.competencias_ata(cliente_id,competencia,ir_nao_coberta,automatica)
 SELECT _cliente_id,cs.competencia,NOT bool_or(cs.coberta),true FROM public.coberturas_ata_socios cs WHERE cs.cliente_id=_cliente_id GROUP BY cs.competencia
 ON CONFLICT(cliente_id,competencia) DO UPDATE SET ir_nao_coberta=excluded.ir_nao_coberta WHERE competencias_ata.automatica;
 -- A cancelled/edited excess must also retire obsolete selections and unpaid tasks.
 UPDATE public.coberturas_ata_socios cs SET coberta=false WHERE cliente_id=_cliente_id AND NOT EXISTS(SELECT 1 FROM public.excedentes_ata_socios(_cliente_id) e WHERE e.socio_id=cs.socio_id AND e.competencia=cs.competencia);
 UPDATE public.tarefas_ir t SET dispensada_cobertura=true WHERE cliente_id=_cliente_id AND origem_cobertura_ata AND NOT EXISTS(SELECT 1 FROM public.excedentes_ata_socios(_cliente_id) e WHERE e.socio_id=t.socio_id AND e.competencia=t.competencia);
 FOR r IN WITH comps AS (SELECT competencia FROM public.distribuicoes WHERE cliente_id=_cliente_id UNION SELECT competencia FROM public.movimentacoes_lucros WHERE cliente_id=_cliente_id AND competencia IS NOT NULL), ajustes AS (SELECT q.competencia,round(coalesce((v_alvos->>q.competencia)::numeric,0)-coalesce((SELECT sum(CASE WHEN tipo='SAIDA' THEN valor ELSE -valor END) FROM public.movimentacoes_lucros WHERE cliente_id=_cliente_id AND competencia=q.competencia AND cliente_origem_id IS NULL AND cliente_destino_id IS NULL),0),2) delta FROM comps q) SELECT * FROM ajustes WHERE delta<>0 ORDER BY delta>0,competencia LOOP
  v_ajuste:=r.delta;
  INSERT INTO public.movimentacoes_lucros(cliente_id,tipo,valor,saldo_anterior,saldo_posterior,descricao,competencia) VALUES(_cliente_id,CASE WHEN v_ajuste>0 THEN 'SAIDA' ELSE 'ENTRADA' END,abs(v_ajuste),v_saldo,v_saldo-v_ajuste,'Ajuste de recálculo - competência '||r.competencia||CASE WHEN v_motivo IS NULL THEN '' ELSE ' | Motivo: '||v_motivo END,r.competencia);
  v_saldo:=v_saldo-v_ajuste; v_ajustes:=v_ajustes+1;
 END LOOP;
 UPDATE public.clientes SET saldo_lucros_acumulados=v_saldo WHERE id=_cliente_id;
 PERFORM set_config('app.ata_recalculando',coalesce(v_flag,''),true);
 RETURN jsonb_build_object('ajustes',v_ajustes,'saldo',v_saldo,'saldo_extrato',v_saldo,'divergente',false);
END; $$;

CREATE FUNCTION public.listar_cobertura_ata(_cliente_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_result jsonb;
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Acesso negado'; END IF;
 SELECT jsonb_build_object('saldo_base',public.saldo_base_cobertura_ata(_cliente_id),'itens',coalesce((
 SELECT jsonb_agg(q.item ORDER BY q.competencia,q.nome) FROM (
 SELECT e.competencia,s.nome,jsonb_build_object('socio_id',e.socio_id,'socio',s.nome,'competencia',e.competencia,'total_distribuido',e.total_distribuido,'excedente',e.excedente,'valor_ir',round(e.total_distribuido*0.10,2),'coberta',coalesce(cs.coberta,(SELECT coalesce(sum(CASE WHEN tipo='SAIDA' THEN valor ELSE -valor END),0) FROM public.movimentacoes_lucros WHERE cliente_id=_cliente_id AND competencia=e.competencia AND cliente_origem_id IS NULL AND cliente_destino_id IS NULL)>=(SELECT sum(excedente) FROM public.excedentes_ata_socios(_cliente_id) x WHERE x.competencia=e.competencia))) item
 FROM public.excedentes_ata_socios(_cliente_id) e JOIN public.socios s ON s.id=e.socio_id LEFT JOIN public.coberturas_ata_socios cs ON cs.cliente_id=_cliente_id AND cs.socio_id=e.socio_id AND cs.competencia=e.competencia
 ) q),'[]'::jsonb)) INTO v_result;
 RETURN v_result;
END; $$;
REVOKE ALL ON FUNCTION public.listar_cobertura_ata(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.listar_cobertura_ata(uuid) TO authenticated;

CREATE FUNCTION public.confirmar_cobertura_ata(_cliente_id uuid,_coberturas jsonb,_saldo_base numeric,_motivo text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.clientes%ROWTYPE; r record; v_soma numeric; v_base numeric; v_escolhida boolean; v_anterior boolean; v_result jsonb;
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Acesso negado'; END IF;
 SELECT * INTO c FROM public.clientes WHERE id=_cliente_id FOR UPDATE;
 IF c.id IS NULL OR NOT c.ata_registrada THEN RAISE EXCEPTION 'Empresa sem ata registrada'; END IF;
 IF jsonb_typeof(_coberturas) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Seleção inválida'; END IF;
 v_base:=public.saldo_base_cobertura_ata(_cliente_id);
 IF _saldo_base IS NULL OR v_base<>_saldo_base THEN RAISE EXCEPTION 'O saldo mudou. Atualize a seleção.'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(_coberturas) a WHERE NOT EXISTS(SELECT 1 FROM public.excedentes_ata_socios(_cliente_id) e WHERE e.socio_id::text=a->>'socio_id' AND e.competencia=a->>'competencia')) THEN RAISE EXCEPTION 'Seleção fora dos excedentes atuais'; END IF;
 SELECT coalesce(sum(excedente),0) INTO v_soma FROM public.excedentes_ata_socios(_cliente_id) e WHERE EXISTS(SELECT 1 FROM jsonb_array_elements(_coberturas) a WHERE a->>'socio_id'=e.socio_id::text AND a->>'competencia'=e.competencia);
 IF v_soma>v_base THEN RAISE EXCEPTION 'Saldo insuficiente para cobertura integral. Não é permitido abatimento parcial.'; END IF;
 PERFORM set_config('app.ata_motivo',coalesce(nullif(trim(_motivo),''),'Escolha de cobertura pelo administrador'),true);
 FOR r IN SELECT e.*,coalesce(cs.coberta,(SELECT coalesce(sum(CASE WHEN tipo='SAIDA' THEN valor ELSE -valor END),0) FROM public.movimentacoes_lucros WHERE cliente_id=_cliente_id AND competencia=e.competencia AND cliente_origem_id IS NULL AND cliente_destino_id IS NULL)>=(SELECT sum(excedente) FROM public.excedentes_ata_socios(_cliente_id) x WHERE x.competencia=e.competencia)) anterior FROM public.excedentes_ata_socios(_cliente_id) e LEFT JOIN public.coberturas_ata_socios cs ON cs.cliente_id=_cliente_id AND cs.socio_id=e.socio_id AND cs.competencia=e.competencia LOOP
  v_escolhida:=EXISTS(SELECT 1 FROM jsonb_array_elements(_coberturas) a WHERE a->>'socio_id'=r.socio_id::text AND a->>'competencia'=r.competencia);
  IF r.anterior AND NOT v_escolhida AND nullif(trim(_motivo),'') IS NULL THEN RAISE EXCEPTION 'Informe o motivo do estorno da cobertura'; END IF;
  INSERT INTO public.coberturas_ata_socios(cliente_id,socio_id,competencia,coberta,manual) VALUES(_cliente_id,r.socio_id,r.competencia,v_escolhida,true) ON CONFLICT(cliente_id,socio_id,competencia) DO UPDATE SET coberta=excluded.coberta,manual=true;
  IF r.anterior IS DISTINCT FROM v_escolhida THEN INSERT INTO public.cobertura_ata_historico(cliente_id,socio_id,competencia,coberta_anterior,coberta_nova,motivo,usuario_id) VALUES(_cliente_id,r.socio_id,r.competencia,r.anterior,v_escolhida,coalesce(nullif(trim(_motivo),''),'Escolha de cobertura pelo administrador'),auth.uid()); END IF;
 END LOOP;
 UPDATE public.clientes SET cobertura_ata_manual=true WHERE id=_cliente_id;
 v_result:=public.recalcular_abatimentos_ata_interno(_cliente_id);
 PERFORM set_config('app.ata_motivo','',true);
 RETURN v_result;
END; $$;
REVOKE ALL ON FUNCTION public.confirmar_cobertura_ata(uuid,jsonb,numeric,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.confirmar_cobertura_ata(uuid,jsonb,numeric,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.recalcular_ata_apos_marcacao() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF current_setting('app.ata_recalculando',true)='true' THEN IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW; END IF;
 IF TG_OP='DELETE' THEN PERFORM public.recalcular_abatimentos_ata_interno(OLD.cliente_id); RETURN OLD; END IF;
 PERFORM public.recalcular_abatimentos_ata_interno(NEW.cliente_id); RETURN NEW;
END; $$;

-- Keep alert rechecks consistent with integral partner/month coverage, never delete resolved coverage alerts.
CREATE OR REPLACE FUNCTION public.recalcular_alerta_50k(_cliente_id uuid,_socio_id uuid,_competencia text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_total numeric; v_ata boolean; v_coberta boolean;
BEGIN
 SELECT coalesce(sum(i.valor),0) INTO v_total FROM public.distribuicao_itens i JOIN public.distribuicoes d ON d.id=i.distribuicao_id JOIN public.socios s ON s.id=i.socio_id WHERE d.cliente_id=_cliente_id AND i.socio_id=_socio_id AND d.competencia=_competencia AND d.status<>'CANCELADA' AND coalesce(s.tipo_pessoa,'PF')='PF';
 IF v_total<=50000 THEN UPDATE public.alertas SET resolvido=true,resolucao_justificativa='Sem excedente atual após alteração da distribuição',resolucao_data=now() WHERE cliente_id=_cliente_id AND socio_id=_socio_id AND competencia=_competencia AND tipo='ALERTA_50K'; RETURN; END IF;
 SELECT ata_registrada INTO v_ata FROM public.clientes WHERE id=_cliente_id;
 IF v_ata THEN
  SELECT coberta INTO v_coberta FROM public.coberturas_ata_socios WHERE cliente_id=_cliente_id AND socio_id=_socio_id AND competencia=_competencia;
  PERFORM public.sincronizar_ir_cobertura_ata(_cliente_id,_socio_id,_competencia,v_total,coalesce(v_coberta,false));
 ELSE
  UPDATE public.alertas SET descricao='Total distribuído: R$ '||v_total||' | Excedente: R$ '||(v_total-50000)||' | IR (10% do total): R$ '||round(v_total*0.10,2) WHERE cliente_id=_cliente_id AND socio_id=_socio_id AND competencia=_competencia AND tipo='ALERTA_50K' AND NOT resolvido;
  IF NOT EXISTS(SELECT 1 FROM public.alertas WHERE cliente_id=_cliente_id AND socio_id=_socio_id AND competencia=_competencia AND tipo='ALERTA_50K') THEN INSERT INTO public.alertas(cliente_id,socio_id,competencia,tipo,descricao) VALUES(_cliente_id,_socio_id,_competencia,'ALERTA_50K','Total distribuído: R$ '||v_total||' | IR (10% do total): R$ '||round(v_total*0.10,2)); END IF;
 END IF;
END; $$;
REVOKE ALL ON FUNCTION public.recalcular_alerta_50k(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
