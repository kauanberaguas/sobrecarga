# Sobrecarga

App Android para anotar o treino da academia sem reescrever tudo a cada vez. O treino abre pronto, com as cargas novas já calculadas, e você só anota as repetições. Os dados ficam **só no celular**.

## O que ele faz

- **Rotinas por dia da semana.** Monte a `upper1` uma vez. Na próxima segunda, o app pergunta "Hoje é segunda" e mostra a upper1 pronta pra começar.
- **Treino pronto.** Cada exercício vem com as séries da última vez (aq, prep, val) e as cargas novas. Você só digita as reps. Ao lado de cada série aparece o que você fez antes.
- **Progressão automática.** Se você bateu as reps em todas as séries válidas, a carga sobe pelo menos **2%**, arredondada para o menor aumento do aparelho (ex.: 1,25 kg por lado). Se não bateu, a carga fica igual e a meta continua a mesma. Depois de **21 dias** sem fazer um exercício, a carga não sobe e ele aparece como **retorno**.
- **Pode mudar no dia.** Dá pra adicionar, trocar, remover ou reordenar exercícios. No fim, o app pergunta se a mudança fica salva na rotina ou se foi só hoje.
- **Painel da semana.** Mostra quantos exercícios subiram, mantiveram ou caíram em relação à última vez que você fez cada um. A comparação usa a força estimada da melhor série válida: carga × (1 + reps ÷ 30). Aquecimento e preparação não entram.
- **Página de cada exercício.** Tem gráfico da evolução, recorde e histórico completo.
- **Anotação do seu jeito.** A carga pode ser **por lado** (`25-25`) ou **total** (`72`). Dá pra marcar uma série como aquecimento, preparação ou válida, e pôr anotações ("com ajuda", "bilateral"). O cardio vai no fim do treino.
- **Outros recursos.** Tema claro e escuro, backup e importação. Exercícios cadastrados com nomes diferentes podem ser juntados num só.

## Como gerar o APK

1. Crie um repositório novo no GitHub (ex.: `sobrecarga`) e envie **todos** os arquivos desta pasta, incluindo a pasta `.github`.
2. Configure a chave de assinatura (veja abaixo). Sem ela o app também é gerado, mas como versão de teste. Nesse caso, para atualizar pode ser preciso desinstalar, e **desinstalar apaga os treinos**.
3. Vá em **Actions → Gerar APK**. Ele roda sozinho a cada envio. O APK fica em **Artifacts** no fim da página do build.
4. Para publicar uma versão, vá em **Releases → Draft a new release**, crie uma tag (ex.: `v1.0.0`) e publique. O `Sobrecarga.apk` aparece na release em alguns minutos.

### Chave de assinatura (uma vez só)

Ela garante que as versões novas instalem **por cima** e que os treinos continuem no celular.

Em **Settings → Secrets and variables → Actions → New repository secret**, crie dois secrets:

| Secret | Valor |
|---|---|
| `ANDROID_KEYSTORE_PASSWORD` | a senha da chave |
| `ANDROID_KEYSTORE` | a chave em base64 (um texto grande) |

**Se você já tem a chave do Boletim de Bolso**, pode usar os mesmos dois valores. O workflow descobre sozinho o apelido da chave.

**Se não tem, crie uma nova pelo próprio GitHub:**

1. Crie só o secret `ANDROID_KEYSTORE_PASSWORD` com uma senha que você invente.
2. Em **Actions → Criar chave do Android (só uma vez) → Run workflow**, rode o workflow.
3. Quando terminar, abra o build e baixe o artifact `chave-android`. Dentro dele está o `ANDROID_KEYSTORE.txt`.
4. Crie o secret `ANDROID_KEYSTORE` colando o conteúdo desse arquivo.
5. Volte no build e **apague o artifact**. Guarde o `.txt` e a senha num lugar seguro: sem eles, não dá para atualizar o app por cima no futuro.

## Seus dados

- Tudo fica num banco de dados dentro do app, no celular. Não existe servidor, conta nem internet.
- **Faça backup** em **Ajustes → Exportar backup** e salve no Drive ou no WhatsApp. Se o celular for trocado ou o app desinstalado, só o backup recupera os treinos.
- **Importar backup** junta o arquivo com o que já existe (sem duplicar treinos) ou substitui tudo.

## Estrutura

```
www/index.html        tela
www/css/style.css     estilos (tema claro e escuro)
www/js/calc.js        contas: progressão, força estimada, painel, backup
www/js/db.js          banco de dados (IndexedDB)
www/js/plataforma.js  Android: compartilhar backup e botão voltar
www/js/app.js         telas
resources/            ícone
```

Para testar no PC sem compilar, abra a pasta `www` com um servidor simples (ex.: `npx serve www`) e acesse pelo navegador.
