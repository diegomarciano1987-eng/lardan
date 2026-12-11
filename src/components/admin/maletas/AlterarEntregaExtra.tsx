import * as React from 'react';
import { useMutation } from '@tanstack/react-query';
import { Pencil, Save } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { SmartSelect } from '@/components/premium/SmartSelect';
import { VIA_EXTRA, type ViaExtra, traduzir } from '@/lib/maletas';
import { alterarEntregaExtra } from '@/lib/maleta-ajustes';

export function AlterarEntregaExtra({ movimentoId, atual, onFeito }: { movimentoId: string; atual: string | null; onFeito: () => void }) {
  const [aberto, setAberto] = React.useState(false);
  const [via, setVia] = React.useState(atual ?? '');
  const [motivo, setMotivo] = React.useState('');
  const salvar = useMutation({
    mutationFn: () => alterarEntregaExtra(movimentoId, via as ViaExtra, motivo, atual),
    onSuccess: () => { toast.success('Forma de entrega atualizada.'); setAberto(false); onFeito(); },
    onError: (e) => toast.error(traduzir(e)),
  });
  return <>
    <Button size="sm" variant="outline" data-testid="alterar-entrega-extra" onClick={() => { setVia(atual ?? ''); setMotivo(''); setAberto(true); }}><Pencil />Alterar forma de entrega</Button>
    <Dialog open={aberto} onOpenChange={setAberto}><DialogContent>
      <DialogHeader><DialogTitle>Alterar forma de entrega</DialogTitle><DialogDescription>Peças extras deste lançamento</DialogDescription></DialogHeader>
      <label className="grid gap-2 text-sm">Forma de entrega<SmartSelect value={via} onChange={setVia} options={Object.entries(VIA_EXTRA).map(([value,label]) => ({ value,label }))} /></label>
      <label className="grid gap-2 text-sm">Motivo<textarea className="admin-input" maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
      <DialogFooter><Button variant="outline" onClick={() => setAberto(false)}>Cancelar</Button><Button disabled={!via || via === atual || motivo.trim().length < 5 || salvar.isPending} onClick={() => salvar.mutate()}><Save />Salvar entrega</Button></DialogFooter>
    </DialogContent></Dialog>
  </>;
}