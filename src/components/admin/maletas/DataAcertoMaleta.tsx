import * as React from 'react';
import { format, parseISO } from 'date-fns';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Save } from 'lucide-react';
import { toast } from 'sonner';
import { useAdminRoles } from '@/components/admin/AdminShell';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/premium/DateField';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { alterarDataAcerto } from '@/lib/maleta-ajustes';
import { traduzir } from '@/lib/maletas';

export function DataAcertoMaleta({ cycleId, atual, status }: { cycleId: string; atual: string | null; status: string }) {
  const master = useAdminRoles().includes('master');
  const qc = useQueryClient();
  const [aberto,setAberto] = React.useState(false);
  const [data,setData] = React.useState<Date>();
  const [motivo,setMotivo] = React.useState('');
  const salvar = useMutation({
    mutationFn: () => { if (!data) throw new Error('Informe a data.'); return alterarDataAcerto(cycleId,format(data,'yyyy-MM-dd'),motivo,atual); },
    onSuccess: async () => { toast.success('Data do acerto atualizada.'); setAberto(false); await qc.invalidateQueries(); },
    onError: (e) => toast.error(traduzir(e)),
  });
  return <div className="flex flex-wrap items-center gap-3" data-testid="data-acerto-maleta">
    <span className="text-sm font-semibold text-ledger-text">Acerto: {atual ? format(parseISO(atual),'dd/MM/yyyy') : 'Sem data'}</span>
    {master && !['encerrada','cancelada'].includes(status) && <Button size="sm" variant="outline" onClick={() => { setData(atual ? parseISO(atual) : undefined); setMotivo(''); setAberto(true); }}><CalendarClock />Alterar data de acerto</Button>}
    <Dialog open={aberto} onOpenChange={setAberto}><DialogContent>
      <DialogHeader><DialogTitle>Alterar data de acerto</DialogTitle><DialogDescription>Esta maleta · atual: {atual ? format(parseISO(atual),'dd/MM/yyyy') : 'sem data'}</DialogDescription></DialogHeader>
      <label htmlFor="nova-data-acerto" className="grid gap-2 text-sm">Nova data<DateField id="nova-data-acerto" value={data} onChange={setData} /></label>
      <label className="grid gap-2 text-sm">Motivo<textarea className="admin-input" maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
      <DialogFooter><Button variant="outline" onClick={() => setAberto(false)}>Cancelar</Button><Button disabled={!data || motivo.trim().length < 5 || salvar.isPending || (data && format(data,'yyyy-MM-dd') === atual)} onClick={() => salvar.mutate()}><Save />Salvar data</Button></DialogFooter>
    </DialogContent></Dialog>
  </div>;
}