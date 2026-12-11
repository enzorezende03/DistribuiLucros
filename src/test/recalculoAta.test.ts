// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, afterAll, it, expect } from 'vitest';

let db: PGlite;
const cliente = '00000000-0000-0000-0000-000000000001';
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth; CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS 'SELECT null::uuid';
    CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql AS 'SELECT current_setting(''test.admin'',true) IS DISTINCT FROM ''false''';
    CREATE FUNCTION public.is_cliente_owner(uuid) RETURNS boolean LANGUAGE sql AS 'SELECT false';
    CREATE TABLE clientes(id uuid PRIMARY KEY, ata_registrada boolean, saldo_lucros_acumulados numeric);
    CREATE TABLE socios(id uuid PRIMARY KEY, tipo_pessoa text, nome text);
    CREATE TABLE distribuicoes(id uuid PRIMARY KEY, cliente_id uuid, competencia text, status text, valor_total numeric);
    CREATE TABLE distribuicao_itens(id uuid PRIMARY KEY, distribuicao_id uuid, socio_id uuid, valor numeric);
    CREATE TABLE movimentacoes_lucros(id uuid DEFAULT gen_random_uuid(),cliente_id uuid,tipo text,valor numeric,saldo_anterior numeric,saldo_posterior numeric,descricao text,competencia text,distribuicao_id uuid,cliente_origem_id uuid,cliente_destino_id uuid,created_at timestamptz DEFAULT now());
    CREATE TABLE alertas(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),cliente_id uuid,socio_id uuid,competencia text,tipo text,descricao text,resolvido boolean DEFAULT false,resolucao_tipo text,resolucao_justificativa text,resolucao_data timestamptz,created_at timestamptz DEFAULT now());
    CREATE TABLE tarefas_ir(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),alerta_id uuid,cliente_id uuid,socio_id uuid,competencia text,descricao text,status text DEFAULT 'PENDENTE',observacao text,created_at timestamptz DEFAULT now(),concluida_em timestamptz);
    INSERT INTO clientes VALUES ('${cliente}',true,1000000);
    INSERT INTO socios VALUES ('00000000-0000-0000-0000-000000000002','PF','PF'),('00000000-0000-0000-0000-000000000003','PJ','PJ');
    INSERT INTO movimentacoes_lucros(cliente_id,tipo,valor) VALUES ('${cliente}','ENTRADA',1000000);`);
  await db.exec(readFileSync('drizzle/migrations/0008_recalculo_abatimentos_ata_por_competencia.sql', 'utf8'));
  await db.exec(readFileSync('drizzle/migrations/0009_cobertura_integral_ata_por_socio.sql', 'utf8'));
  await db.exec(`CREATE TRIGGER item AFTER INSERT OR UPDATE OR DELETE ON distribuicao_itens FOR EACH ROW EXECUTE FUNCTION reconciliar_abatimento_on_item();
    CREATE TRIGGER dist AFTER UPDATE ON distribuicoes FOR EACH ROW EXECUTE FUNCTION abater_saldo_lucros_na_aprovacao();`);
}, 30000);
afterAll(async () => { await db.close(); });
const saldo = async () => Number((await db.query<{saldo_lucros_acumulados: string}>('SELECT saldo_lucros_acumulados FROM clientes')).rows[0].saldo_lucros_acumulados);
it('inclui pendentes PF, ignora PJ e mantém o histórico após edição e cancelamento', async () => {
  await db.exec(`INSERT INTO distribuicoes VALUES ('00000000-0000-0000-0000-000000000004','${cliente}','2026-03','ENVIADA_AO_CONTADOR',120000);
    INSERT INTO distribuicao_itens VALUES ('00000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000002',120000),('00000000-0000-0000-0000-000000000006','00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000003',900000);`);
  expect(await saldo()).toBe(930000);
  await db.exec(`UPDATE distribuicao_itens SET valor=80000 WHERE id='00000000-0000-0000-0000-000000000005'`);
  expect(await saldo()).toBe(970000);
  await db.exec(`UPDATE distribuicoes SET status='CANCELADA'`);
  expect(await saldo()).toBe(1000000);
  const rows = (await db.query<{tipo: string; valor: string; descricao: string}>('SELECT tipo,valor,descricao FROM movimentacoes_lucros WHERE competencia IS NOT NULL ORDER BY created_at,id')).rows;
  expect(rows).toHaveLength(3);
  expect(rows.filter(r => r.tipo === 'SAIDA').map(r => Number(r.valor))).toEqual([70000]);
  expect(rows.filter(r => r.tipo === 'ENTRADA').map(r => Number(r.valor)).sort()).toEqual([30000,40000]);
  expect(rows.every(r => r.descricao === 'Ajuste de recálculo - competência 2026-03')).toBe(true);
});
it('zera competências sem cobertura e o recálculo repetido não duplica ajustes', async () => {
  await db.exec(`UPDATE distribuicoes SET status='APROVADA'; INSERT INTO competencias_ata(cliente_id,competencia,ir_nao_coberta) VALUES ('${cliente}','2026-03',true) ON CONFLICT(cliente_id,competencia) DO UPDATE SET ir_nao_coberta=true,automatica=false`);
  expect(await saldo()).toBe(1000000);
  const before = (await db.query('SELECT count(*) n FROM movimentacoes_lucros')).rows;
  await db.query(`SELECT recalcular_abatimentos_ata('${cliente}')`);
  expect((await db.query('SELECT count(*) n FROM movimentacoes_lucros')).rows).toEqual(before);
  await db.exec(`UPDATE competencias_ata SET ir_nao_coberta=false`);
  expect(await saldo()).toBe(970000);
});
it('reconcilia as três diferenças da V5 com cobertura automática integral, sem abater parcialmente', async () => {
  await db.exec(`ALTER TABLE distribuicao_itens DISABLE TRIGGER item; ALTER TABLE distribuicoes DISABLE TRIGGER dist;
    DELETE FROM movimentacoes_lucros; DELETE FROM distribuicao_itens; DELETE FROM distribuicoes;
    INSERT INTO movimentacoes_lucros(cliente_id,tipo,valor) VALUES ('${cliente}','ENTRADA',1000000);`);
  for (const [month, antigo, esperado] of [['03',383577.42,379841.48],['04',354334.46,137449.88],['06',249828.41,535316.74]] as const) {
    await db.query(`INSERT INTO distribuicoes VALUES (gen_random_uuid(),$1,$2,'APROVADA',$3)`,[cliente,`2026-${month}`,esperado+50000]);
    await db.query(`INSERT INTO distribuicao_itens SELECT gen_random_uuid(),id,'00000000-0000-0000-0000-000000000002',$1 FROM distribuicoes WHERE competencia=$2`,[esperado+50000,`2026-${month}`]);
    await db.query(`INSERT INTO movimentacoes_lucros(cliente_id,tipo,valor,competencia) VALUES ($1,'SAIDA',$2,$3)`,[cliente,antigo,`2026-${month}`]);
  }
  await db.query(`SELECT recalcular_abatimentos_ata('${cliente}')`);
  const ajustes = (await db.query<{competencia:string;tipo:string;valor:string}>(`SELECT competencia,tipo,valor FROM movimentacoes_lucros WHERE descricao LIKE 'Ajuste%' ORDER BY competencia`)).rows;
  expect(ajustes.map(r => [r.competencia,r.tipo,Number(r.valor)])).toEqual([['2026-03','ENTRADA',3735.94],['2026-04','ENTRADA',216884.58],['2026-06','ENTRADA',249828.41]]);
  expect(await saldo()).toBe(482708.64);
  expect(Number((await db.query<{total:string}>(`SELECT sum(CASE WHEN tipo='ENTRADA' THEN valor ELSE -valor END) total FROM movimentacoes_lucros`)).rows[0].total)).toBe(await saldo());
});
it('reconcilia competências antiga e nova quando a distribuição muda de mês e quando é excluída', async () => {
  await db.exec(`ALTER TABLE distribuicao_itens ENABLE TRIGGER item; ALTER TABLE distribuicoes ENABLE TRIGGER dist;
    UPDATE distribuicoes SET competencia='2026-07' WHERE competencia='2026-06'`);
  const net = async (comp: string) => Number((await db.query<{total:string}>(`SELECT coalesce(sum(CASE WHEN tipo='SAIDA' THEN valor ELSE -valor END),0) total FROM movimentacoes_lucros WHERE competencia=$1`,[comp])).rows[0].total);
  expect(await net('2026-06')).toBe(0);
  expect(await net('2026-07')).toBe(0);
  await db.exec(`DELETE FROM distribuicao_itens WHERE distribuicao_id IN (SELECT id FROM distribuicoes WHERE competencia='2026-07'); DELETE FROM distribuicoes WHERE competencia='2026-07'`);
  expect(await net('2026-07')).toBe(0);
});
it('seleciona um sócio no mesmo mês, cria tarefa para o outro e resolve os alertas corretamente', async () => {
  await db.exec(`INSERT INTO socios VALUES ('00000000-0000-0000-0000-000000000007','PF','Outro PF');
    INSERT INTO distribuicoes VALUES ('00000000-0000-0000-0000-000000000008','${cliente}','2026-08','APROVADA',220000);
    INSERT INTO distribuicao_itens VALUES ('00000000-0000-0000-0000-000000000009','00000000-0000-0000-0000-000000000008','00000000-0000-0000-0000-000000000002',100000),('00000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000008','00000000-0000-0000-0000-000000000007',120000);`);
  const escolha = JSON.stringify([{ socio_id: '00000000-0000-0000-0000-000000000007', competencia: '2026-08' }]);
  await db.query(`SELECT confirmar_cobertura_ata($1,$2::jsonb,1000000,'Redistribuição solicitada')`,[cliente,escolha]);
  expect(await saldo()).toBe(930000);
  const tarefas = (await db.query<{total_distribuido:string;valor_ir:string;vencimento:string}>(`SELECT total_distribuido,valor_ir,vencimento::text FROM tarefas_ir WHERE competencia='2026-08' AND socio_id='00000000-0000-0000-0000-000000000002' AND NOT dispensada_cobertura`)).rows;
  expect(tarefas).toHaveLength(1); expect(Number(tarefas[0].total_distribuido)).toBe(100000); expect(Number(tarefas[0].valor_ir)).toBe(10000); expect(tarefas[0].vencimento).toBe('2026-09-30');
  const motivos = (await db.query<{resolucao_justificativa:string}>(`SELECT resolucao_justificativa FROM alertas WHERE competencia='2026-08' ORDER BY socio_id`)).rows;
  expect(motivos.map(r=>r.resolucao_justificativa)).toEqual(['IR devido - recolhimento via Tarefas IR','Coberto por saldo da ata']);
  const count = (await db.query(`SELECT count(*) n FROM movimentacoes_lucros`)).rows;
  await db.query(`SELECT confirmar_cobertura_ata($1,$2::jsonb,1000000,null)`,[cliente,escolha]);
  expect((await db.query(`SELECT count(*) n FROM movimentacoes_lucros`)).rows).toEqual(count);
});
it('exige motivo para estornar e preserva o histórico da cobertura anterior', async () => {
  await expect(db.query(`SELECT confirmar_cobertura_ata($1,'[]',1000000,null)`,[cliente])).rejects.toThrow('motivo do estorno');
  expect(await saldo()).toBe(930000);
  await db.query(`SELECT confirmar_cobertura_ata($1,'[]',1000000,'Estorno solicitado para revisão')`,[cliente]);
  expect(await saldo()).toBe(1000000);
  const hist=(await db.query<{motivo:string}>(`SELECT motivo FROM cobertura_ata_historico WHERE coberta_anterior AND NOT coberta_nova AND competencia='2026-08'`)).rows;
  expect(hist.some(r=>r.motivo==='Estorno solicitado para revisão')).toBe(true);
  const m=(await db.query<{valor:string}>(`SELECT valor FROM movimentacoes_lucros WHERE competencia='2026-08' AND tipo='ENTRADA' AND descricao LIKE '%Estorno solicitado para revisão%'`)).rows;
  expect(m.some(r=>Number(r.valor)===70000)).toBe(true);
});
it('bloqueia escolha sem saldo integral, saldo desatualizado e opções que não existem', async () => {
  await db.exec(`INSERT INTO distribuicoes VALUES ('00000000-0000-0000-0000-000000000011','${cliente}','2026-09','APROVADA',1200000); INSERT INTO distribuicao_itens VALUES (gen_random_uuid(),'00000000-0000-0000-0000-000000000011','00000000-0000-0000-0000-000000000002',1200000)`);
  const escolha=JSON.stringify([{socio_id:'00000000-0000-0000-0000-000000000002',competencia:'2026-09'}]);
  await expect(db.query(`SELECT confirmar_cobertura_ata($1,$2::jsonb,1000000,'Teste')`,[cliente,escolha])).rejects.toThrow('Saldo insuficiente');
  await expect(db.query(`SELECT confirmar_cobertura_ata($1,'[]',999999,'Teste')`,[cliente])).rejects.toThrow('saldo mudou');
  await expect(db.query(`SELECT confirmar_cobertura_ata($1,$2::jsonb,1000000,'Teste')`,[cliente,JSON.stringify([{socio_id:'inexistente',competencia:'2026-09'}])])).rejects.toThrow('Seleção fora');
  expect(await saldo()).toBe(1000000);
});
it('vence no último dia útil do mês seguinte à competência', async () => {
  expect((await db.query<{v:string}>(`SELECT vencimento_ir_competencia('2026-01')::text v`)).rows[0].v).toBe('2026-02-27');
  expect((await db.query<{v:string}>(`SELECT vencimento_ir_competencia('2026-04')::text v`)).rows[0].v).toBe('2026-05-29');
});
it('nega a função pública a quem não é administrador', async () => {
  await db.exec(`SET test.admin='false'`);
  await expect(db.query(`SELECT recalcular_abatimentos_ata('${cliente}')`)).rejects.toThrow('Acesso negado');
});
