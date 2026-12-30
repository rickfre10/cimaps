# Cimaps

*[Read in English](README.md)*

Um mod de **Cities: Skylines** (o primeiro jogo) que mostra sua cidade no navegador como um mapa moderno, com busca.

![Cimaps](docs/workshop/capa-16x9.png)

- Busca de ruas, bairros, serviços, linhas de transporte e prédios com nome
- Rotas de carro, a pé e de transporte público
- Lotação, filas e intervalo de cada linha
- Camadas de trânsito, semáforos, bairros, e origem e destino das viagens
- Exportação em PNG, SVG ou GeoJSON
- Unidades métricas ou imperiais, tema claro ou escuro
- Português, inglês e espanhol

O mapa roda no seu computador. Sua cidade não é enviada para lugar nenhum.

## Instalar

Assine o mod na [Oficina da Steam](https://steamcommunity.com/sharedfiles/filedetails/?id=3864874473), ative **Cimaps** em
Gerenciador de conteúdo → Mods, abra uma cidade e clique no botão redondo do mapa.

## Como funciona

O repositório tem duas partes:

1. **O mod** (`src/`, C#) lê a cidade aberta e grava um arquivo `.moderncsl.json.gz`. Ele também liga um pequeno servidor web
   que só aceita conexões do seu próprio computador (`http://127.0.0.1:8746`, ou a próxima porta livre até a 8755).
2. **O visualizador** (`viewer/`, JavaScript puro) é o mapa em si. O mod serve o visualizador, que importa as cidades
   exportadas e as salva no navegador.

O visualizador não tem etapa de build nem dependências para instalar. Ele também abre arquivos `.cslmap` do CSL Map View.

| Pasta | Conteúdo |
|---|---|
| `src/` | O mod |
| `viewer/` | O app do mapa |
| `lib/` | Biblioteca do UnifiedUI, para a integração opcional do botão |
| `icones/` | Logo, imagens do botão e o script que as gera |
| `docs/` | [Formato do arquivo](docs/format.md) (em inglês) e material da Oficina da Steam |
| `tests/` | Testes do visualizador |

## Compilar

Você precisa do Windows, do jogo instalado e do .NET Framework 3.5 (um recurso opcional do Windows).

```powershell
.\build.ps1              # compila e instala na pasta de mods locais do jogo
.\build.ps1 -NoInstall   # só compila, em .\bin
.\build.ps1 -GameDir "D:\Steam\steamapps\common\Cities_Skylines"
```

Se você também assina o mod na Oficina, desative aquela cópia no jogo. As duas conflitam quando estão ativas juntas.

Para mexer só no visualizador, você não precisa do jogo. Veja o [CONTRIBUTING.md](CONTRIBUTING.md) (em inglês, mas issues e
pull requests em português são bem-vindos).

## Roadmap

Veja o que está planejado, e como sugerir ideias, em [ROADMAP.md](ROADMAP.md) (em inglês).

## Sobre o nome "ModernCSL"

O mod se chamava Modern CSL Map View. O nome antigo continua no namespace, na DLL, nas pastas, na extensão dos arquivos e nas
chaves de configuração. Trocar isso apagaria as opções dos jogadores e quebraria os arquivos existentes. As chaves do navegador
que começam com `spmaps` foram mantidas pelo mesmo motivo.

## Licença

[GPL-3.0-or-later](LICENSE), com uma [exceção](LICENSE-EXCEPTION.md) que permite a ligação com o jogo. Você pode usar, modificar e
compartilhar o Cimaps. Se distribuir uma versão modificada, precisa abrir o código dela com a mesma licença.

Os componentes incluídos estão listados em [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

O Cimaps é um projeto independente, sem afiliação com a Colossal Order, a Paradox Interactive, o Google ou o CSL Map View.
