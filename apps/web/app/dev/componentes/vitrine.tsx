'use client'

import * as React from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  CalendarIcon,
  ChevronDownIcon,
  InboxIcon,
  KanbanIcon,
  LayoutDashboardIcon,
  MessageSquareIcon,
  PlusIcon,
  SettingsIcon,
  Trash2Icon,
  UsersIcon,
} from 'lucide-react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'

import { BarraLateral, BarraLateralItem } from '@/components/app/barra-lateral'
import { Avatar, AvatarFallback, AvatarGroup } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

// Dados fictícios, só para a vitrine.
const negocios = [
  { nome: 'Maria Souza', servico: 'Salário-maternidade', etapa: 'Triagem', valor: 'R$ 6.072,00' },
  { nome: 'João Lima', servico: 'BPC/LOAS', etapa: 'Documentos', valor: 'R$ 18.216,00' },
  { nome: 'Ana Pereira', servico: 'Aposentadoria', etapa: 'Protocolo', valor: 'R$ 24.300,00' },
  { nome: 'Carla Dias', servico: 'Salário-maternidade', etapa: 'Ganho', valor: 'R$ 6.072,00' },
]

const esquemaContato = z.object({
  nome: z.string().min(2, 'Informe o nome.'),
  telefone: z
    .string()
    .regex(/^\(?\d{2}\)?\s?9?\d{4}-?\d{4}$/, 'Telefone com DDD, ex.: (91) 98888-7777.'),
  servico: z.string().min(1, 'Escolha um serviço.'),
  observacao: z.string().max(280, 'Até 280 caracteres.').optional(),
})

type Contato = z.infer<typeof esquemaContato>

function Secao({
  titulo,
  descricao,
  children,
}: {
  titulo: string
  descricao?: string
  children: React.ReactNode
}) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">{titulo}</h2>
        {descricao && <p className="text-sm text-muted-foreground">{descricao}</p>}
      </div>
      {children}
    </section>
  )
}

function FormularioContato() {
  const form = useForm<Contato>({
    resolver: zodResolver(esquemaContato),
    defaultValues: { nome: '', telefone: '', servico: '', observacao: '' },
  })

  function enviar(dados: Contato) {
    toast.success('Contato salvo', { description: `${dados.nome} · ${dados.telefone}` })
    form.reset()
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(enviar)} className="grid gap-4 sm:grid-cols-2">
        <FormField
          control={form.control}
          name="nome"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Nome</FormLabel>
              <FormControl>
                <Input placeholder="Nome completo" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="telefone"
          render={({ field }) => (
            <FormItem>
              <FormLabel>WhatsApp</FormLabel>
              <FormControl>
                <Input placeholder="(91) 98888-7777" inputMode="tel" {...field} />
              </FormControl>
              <FormDescription>Com DDD.</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="servico"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Serviço</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Escolha" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="maternidade">Salário-maternidade</SelectItem>
                  <SelectItem value="bpc">BPC/LOAS</SelectItem>
                  <SelectItem value="aposentadoria">Aposentadoria</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="observacao"
          render={({ field }) => (
            <FormItem className="sm:col-span-2">
              <FormLabel>Observação</FormLabel>
              <FormControl>
                <Textarea placeholder="Sem dados sensíveis aqui." {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="flex gap-2 sm:col-span-2">
          <Button type="submit">Salvar contato</Button>
          <Button type="button" variant="ghost" onClick={() => form.reset()}>
            Limpar
          </Button>
        </div>
      </form>
    </Form>
  )
}

export function Vitrine() {
  const [mostrarArquivados, setMostrarArquivados] = React.useState(false)

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      {/* Borrões de fundo para o vidro aparecer. */}
      <div
        aria-hidden
        className="pointer-events-none fixed -top-32 -left-24 size-[36rem] rounded-full bg-[#8fb3a6] opacity-50 blur-[120px]"
      />
      <div
        aria-hidden
        className="pointer-events-none fixed top-[40%] -right-24 size-[32rem] rounded-full bg-[#e3cfa8] opacity-60 blur-[120px]"
      />

      <div className="relative mx-auto flex max-w-7xl gap-6 p-6">
        <BarraLateral className="sticky top-6 hidden h-[calc(100vh-3rem)] lg:flex">
          <div className="flex items-center gap-2 px-3 py-2">
            <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground">
              C
            </div>
            <span className="font-semibold">CRM Core</span>
          </div>
          <Separator className="my-2" />
          <BarraLateralItem href="#">
            <LayoutDashboardIcon /> Início
          </BarraLateralItem>
          <BarraLateralItem href="#" ativo>
            <KanbanIcon /> Negócios
          </BarraLateralItem>
          <BarraLateralItem href="#">
            <UsersIcon /> Contatos
          </BarraLateralItem>
          <BarraLateralItem href="#">
            <MessageSquareIcon /> Conversas
          </BarraLateralItem>
          <BarraLateralItem href="#">
            <CalendarIcon /> Atividades
          </BarraLateralItem>
          <div className="mt-auto">
            <BarraLateralItem href="#">
              <SettingsIcon /> Configurações
            </BarraLateralItem>
          </div>
        </BarraLateral>

        <main className="min-w-0 flex-1 space-y-10 pb-16">
          <header className="space-y-1">
            <Badge variant="outline">/dev/componentes</Badge>
            <h1 className="text-3xl font-semibold tracking-tight">Componentes</h1>
            <p className="text-muted-foreground">
              shadcn/ui com o tema do CRM Core: sálvia, Inter, raio 12px e variante de vidro.
            </p>
          </header>

          <Secao titulo="Cores do tema">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
              {[
                ['primary', 'bg-primary', '#3d6b5e'],
                ['primary-hover', 'bg-primary-hover', '#2f5449'],
                ['accent', 'bg-accent', '#e7f0ec'],
                ['background', 'bg-background', '#f3f4f7'],
                ['foreground', 'bg-foreground', '#0f172a'],
                ['muted-foreground', 'bg-muted-foreground', '#475569'],
                ['destructive', 'bg-destructive', '#b42318'],
              ].map(([nome, classe, hex]) => (
                <div key={nome} className="rounded-xl border bg-card p-2">
                  <div className={`h-12 rounded-lg border ${classe}`} />
                  <p className="mt-2 text-xs font-medium">{nome}</p>
                  <p className="text-xs text-muted-foreground">{hex}</p>
                </div>
              ))}
            </div>
          </Secao>

          <Secao titulo="Button" descricao="Variantes e tamanhos.">
            <Card>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Button>Padrão</Button>
                  <Button variant="secondary">Secundário</Button>
                  <Button variant="outline">Contorno</Button>
                  <Button variant="ghost">Fantasma</Button>
                  <Button variant="link">Link</Button>
                  <Button variant="destructive">
                    <Trash2Icon /> Excluir
                  </Button>
                  <Button disabled>Desabilitado</Button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="xs">Extra pequeno</Button>
                  <Button size="sm">Pequeno</Button>
                  <Button>Padrão</Button>
                  <Button size="lg">Grande</Button>
                  <Button size="icon-xs" aria-label="Adicionar">
                    <PlusIcon />
                  </Button>
                  <Button size="icon-sm" variant="outline" aria-label="Adicionar">
                    <PlusIcon />
                  </Button>
                  <Button size="icon" variant="secondary" aria-label="Adicionar">
                    <PlusIcon />
                  </Button>
                  <Button size="icon-lg" aria-label="Adicionar">
                    <PlusIcon />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </Secao>

          <Secao titulo="Badge">
            <div className="flex flex-wrap gap-2">
              <Badge>Padrão</Badge>
              <Badge variant="secondary">Secundário</Badge>
              <Badge variant="outline">Contorno</Badge>
              <Badge variant="destructive">Perdido</Badge>
              <Badge variant="ghost">Fantasma</Badge>
              <Badge variant="link">Link</Badge>
              <Badge className="bg-accent text-accent-foreground">Triagem</Badge>
            </div>
          </Secao>

          <Secao
            titulo="Card"
            descricao="Padrão (opaco) e vidro. Conteúdo interno fica quase opaco."
          >
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Cartão padrão</CardTitle>
                  <CardDescription>Fundo branco opaco, sombra leve.</CardDescription>
                  <CardAction>
                    <Badge variant="secondary">Novo</Badge>
                  </CardAction>
                </CardHeader>
                <CardContent className="text-sm">
                  12 negócios abertos, 3 aguardando documentos.
                </CardContent>
                <CardFooter className="gap-2">
                  <Button size="sm">Abrir</Button>
                  <Button size="sm" variant="outline">
                    Arquivar
                  </Button>
                </CardFooter>
              </Card>
              <Card variant="glass">
                <CardHeader>
                  <CardTitle>Cartão de vidro</CardTitle>
                  <CardDescription>variant=&quot;glass&quot;</CardDescription>
                  <CardAction>
                    <Badge>Ativo</Badge>
                  </CardAction>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="rounded-lg border bg-field p-3 text-sm">
                    Cartão interno quase opaco: Maria Souza, salário-maternidade.
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="busca-vidro">Buscar</Label>
                    <Input id="busca-vidro" placeholder="Nome ou telefone" />
                  </div>
                </CardContent>
                <CardFooter>
                  <Button size="sm">Ver todos</Button>
                </CardFooter>
              </Card>
            </div>
          </Secao>

          <Secao titulo="Balões de conversa" descricao="Quase opacos sobre o vidro.">
            <Card variant="glass" className="gap-3 p-4">
              <div className="max-w-[75%] rounded-2xl rounded-bl-sm border bg-field px-3 py-2 text-sm shadow-xs">
                Oi, estou grávida e fui demitida. Tenho direito?
              </div>
              <div className="ml-auto max-w-[75%] rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-sm text-primary-foreground shadow-xs">
                Vamos ver juntas. Qual a data da demissão?
              </div>
            </Card>
          </Secao>

          <Secao titulo="Input, Textarea, Label, Select">
            <Card>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="nome">Nome</Label>
                  <Input id="nome" placeholder="Nome completo" />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="desabilitado">Desabilitado</Label>
                  <Input id="desabilitado" disabled value="Somente leitura" readOnly />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="invalido">Com erro</Label>
                  <Input id="invalido" aria-invalid defaultValue="9188" />
                </div>
                <div className="grid gap-2">
                  <Label>Etapa</Label>
                  <Select defaultValue="triagem">
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectLabel>Comercial</SelectLabel>
                        <SelectItem value="triagem">Triagem pelo bot</SelectItem>
                        <SelectItem value="documentos">Documentos</SelectItem>
                        <SelectItem value="contrato">Contrato</SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label>Tamanho pequeno</Label>
                  <Select>
                    <SelectTrigger size="sm">
                      <SelectValue placeholder="Escolha" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="a">Opção A</SelectItem>
                      <SelectItem value="b">Opção B</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2 sm:col-span-2">
                  <Label htmlFor="nota">Nota</Label>
                  <Textarea id="nota" placeholder="Escreva uma nota..." />
                </div>
              </CardContent>
            </Card>
          </Secao>

          <Secao titulo="Form" descricao="React Hook Form + Zod, mensagens em português.">
            <Card variant="glass">
              <CardContent>
                <FormularioContato />
              </CardContent>
            </Card>
          </Secao>

          <Secao titulo="Tabs">
            <div className="grid gap-4 md:grid-cols-2">
              <Tabs defaultValue="resumo">
                <TabsList>
                  <TabsTrigger value="resumo">Resumo</TabsTrigger>
                  <TabsTrigger value="atividades">Atividades</TabsTrigger>
                  <TabsTrigger value="notas">Notas</TabsTrigger>
                </TabsList>
                <TabsContent value="resumo" className="text-sm text-muted-foreground">
                  Variante padrão.
                </TabsContent>
                <TabsContent value="atividades" className="text-sm text-muted-foreground">
                  Nenhuma atividade.
                </TabsContent>
                <TabsContent value="notas" className="text-sm text-muted-foreground">
                  Nenhuma nota.
                </TabsContent>
              </Tabs>
              <Tabs defaultValue="abertos">
                <TabsList variant="line">
                  <TabsTrigger value="abertos">Abertos</TabsTrigger>
                  <TabsTrigger value="ganhos">Ganhos</TabsTrigger>
                  <TabsTrigger value="perdidos">Perdidos</TabsTrigger>
                </TabsList>
                <TabsContent value="abertos" className="text-sm text-muted-foreground">
                  Variante linha.
                </TabsContent>
                <TabsContent value="ganhos" className="text-sm text-muted-foreground">
                  —
                </TabsContent>
                <TabsContent value="perdidos" className="text-sm text-muted-foreground">
                  —
                </TabsContent>
              </Tabs>
            </div>
          </Secao>

          <Secao titulo="Dropdown, Dialog, Sheet, Tooltip, Sonner">
            <div className="flex flex-wrap gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline">
                    Ações <ChevronDownIcon />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-56">
                  <DropdownMenuLabel>Negócio</DropdownMenuLabel>
                  <DropdownMenuItem>
                    Editar <DropdownMenuShortcut>E</DropdownMenuShortcut>
                  </DropdownMenuItem>
                  <DropdownMenuItem>Mover de etapa</DropdownMenuItem>
                  <DropdownMenuCheckboxItem
                    checked={mostrarArquivados}
                    onCheckedChange={(v) => setMostrarArquivados(v === true)}
                  >
                    Mostrar arquivados
                  </DropdownMenuCheckboxItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive">
                    <Trash2Icon /> Excluir
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="outline">Abrir diálogo</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Marcar como perdido</DialogTitle>
                    <DialogDescription>Informe o motivo da perda.</DialogDescription>
                  </DialogHeader>
                  <Textarea placeholder="Motivo" />
                  <DialogFooter>
                    <DialogClose asChild>
                      <Button variant="outline">Cancelar</Button>
                    </DialogClose>
                    <DialogClose asChild>
                      <Button variant="destructive">Marcar perdido</Button>
                    </DialogClose>
                  </DialogFooter>
                </DialogContent>
              </Dialog>

              {(['default', 'glass'] as const).map((variant) => (
                <Sheet key={variant}>
                  <SheetTrigger asChild>
                    <Button variant="outline">
                      Sheet {variant === 'glass' ? 'de vidro' : 'padrão'}
                    </Button>
                  </SheetTrigger>
                  <SheetContent variant={variant}>
                    <SheetHeader>
                      <SheetTitle>Maria Souza</SheetTitle>
                      <SheetDescription>Salário-maternidade · Triagem</SheetDescription>
                    </SheetHeader>
                    <div className="grid gap-3 px-4">
                      <div className="rounded-lg border bg-field p-3 text-sm">
                        Última mensagem há 5 min.
                      </div>
                      <div className="grid gap-2">
                        <Label htmlFor={`nota-${variant}`}>Nota</Label>
                        <Textarea id={`nota-${variant}`} placeholder="Escreva uma nota..." />
                      </div>
                    </div>
                    <SheetFooter>
                      <Button>Salvar</Button>
                      <SheetClose asChild>
                        <Button variant="outline">Fechar</Button>
                      </SheetClose>
                    </SheetFooter>
                  </SheetContent>
                </Sheet>
              ))}

              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" aria-label="Caixa de entrada">
                    <InboxIcon />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Caixa de entrada</TooltipContent>
              </Tooltip>

              <Button variant="secondary" onClick={() => toast('Atividade criada')}>
                Toast
              </Button>
              <Button
                variant="secondary"
                onClick={() => toast.success('Negócio ganho', { description: 'Maria Souza' })}
              >
                Toast de sucesso
              </Button>
              <Button variant="secondary" onClick={() => toast.error('Falha ao salvar')}>
                Toast de erro
              </Button>
            </div>
          </Secao>

          <Secao titulo="Table">
            <Card className="py-2">
              <CardContent className="px-2">
                <Table>
                  <TableCaption>Negócios fictícios.</TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Contato</TableHead>
                      <TableHead>Serviço</TableHead>
                      <TableHead>Etapa</TableHead>
                      <TableHead className="text-right">Valor</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {negocios.map((n) => (
                      <TableRow key={n.nome}>
                        <TableCell className="font-medium">{n.nome}</TableCell>
                        <TableCell>{n.servico}</TableCell>
                        <TableCell>
                          <Badge variant={n.etapa === 'Ganho' ? 'default' : 'secondary'}>
                            {n.etapa}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{n.valor}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </Secao>

          <Secao titulo="Avatar, Separator, ScrollArea, Skeleton">
            <div className="grid gap-4 md:grid-cols-3">
              <Card>
                <CardContent className="space-y-4">
                  <div className="flex items-center gap-3">
                    <Avatar size="sm">
                      <AvatarFallback>MS</AvatarFallback>
                    </Avatar>
                    <Avatar>
                      <AvatarFallback>JL</AvatarFallback>
                    </Avatar>
                    <Avatar size="lg">
                      <AvatarFallback className="bg-accent text-accent-foreground">
                        AP
                      </AvatarFallback>
                    </Avatar>
                  </div>
                  <AvatarGroup>
                    {['MS', 'JL', 'AP', 'CD'].map((i) => (
                      <Avatar key={i}>
                        <AvatarFallback>{i}</AvatarFallback>
                      </Avatar>
                    ))}
                  </AvatarGroup>
                  <Separator />
                  <div className="flex h-5 items-center gap-3 text-sm">
                    <span>Contatos</span>
                    <Separator orientation="vertical" />
                    <span>Negócios</span>
                    <Separator orientation="vertical" />
                    <span>Atividades</span>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <ScrollArea className="h-40 rounded-lg border bg-field">
                    <div className="p-3">
                      <p className="mb-2 text-sm font-medium">Etiquetas</p>
                      {Array.from({ length: 20 }, (_, i) => (
                        <div key={i} className="border-b py-1.5 text-sm last:border-0">
                          Etiqueta {i + 1}
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="space-y-3">
                  <div className="flex items-center gap-3">
                    <Skeleton className="size-10 rounded-full" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-4 w-1/2" />
                    </div>
                  </div>
                  <Skeleton className="h-20 w-full" />
                </CardContent>
              </Card>
            </div>
          </Secao>
        </main>
      </div>
    </div>
  )
}
