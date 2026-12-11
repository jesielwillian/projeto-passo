
## PASSO EXPRESS — rastreamento demonstrativo

A PASSO EXPRESS é uma experiência visual de rastreamento simulada. Ela não coleta GPS de entregadores e não representa a localização real de uma encomenda.

### Ativação
1. No Supabase, execute `supabase/passo-express-tracking.sql` no SQL Editor.
2. Publique o projeto atualizado na Vercel.
3. No painel `/admin/`, abra **Pedidos**.
4. Para um pedido com pagamento aprovado, clique em **Ativar** na coluna PASSO EXPRESS.
5. O pedido passa para **Saiu para entrega**, recebe o código curto e o cliente pode acompanhar em `/rastreio.html`.

A rota demonstrativa é fixa e identificada como simulação (São Paulo/SP). O marcador avança ao longo de 18 minutos e permanece próximo ao destino até o administrador marcar o pedido como entregue. Para interromper, use **Pausar**.

### Código do cliente
O código exibido é formado pelos primeiros 8 caracteres do UUID do pedido, conforme a função `lookup_order_id_by_short_code` já existente no projeto.
