# SCRIPT PARA REALOCAÇÃO DE SETORES, GRUPOS E DEPARTAMENTOS

Este script tem como objetivo remanejar os funcionarios para seus setores corretos sem perder tempo.

## Sobre o funcionamento
O script irá receber de um .env o token de acesso para utilizar no header das requests e por meio de chamadas http fará o remanejamento de funcionários a partir dos ids que tambem serão passados no .env

## Variáveis que serão lidas no .env
USER_IDS receberá um array de ids de funcionários que serão remanejados
COD_DEPARTAMENTO será o código do novo departamento que ele irá pertencer
COD_SETOR será o código do setor que ele irá pertencer
COD_GRUPO será o código do grupo que ele irá pertencer
TOKEN_ACESSO será o token usado nas requests para autenticar no sistema
DOMINIO_URL será o domínio da url apontando para o ambiente correto
## Sobre o processo de remanejamento

Durante o loop que irá varrer os user_ids, para cada id será feito:
- chamada para buscar os grupos, setores e departamento que o usuário pertence:
    url: DOMINIO_URL_AQUI/remoto/gerencia/admin/funcionario/:user_id
    Exemplo de chamada:
        curl --url 'DOMINIO_URL_AQUI/remoto/gerencia/admin/funcionario/10059' \
        -H 'Accept: */*' \
        -H 'Accept-Language: pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7' \
        -H 'Connection: keep-alive' \
        -b '_dd_s=<COOKIE_DD_S>; NovoRevan=TOKEN_AQUI' \
        -H 'Referer: DOMINIO_URL_AQUI/' \
        -H 'Sec-Fetch-Dest: empty' \
        -H 'Sec-Fetch-Mode: cors' \
        -H 'Sec-Fetch-Site: same-origin' \
        -H 'User-Agent: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36' \
        -H 'X-Auth-Brisanet: <X_AUTH_BRISANET>' \
        -H 'sec-ch-ua: "Not-A.Brand";v="99", "Google Chrome";v="157", "Chromium";v="157"' \
        -H 'sec-ch-ua-mobile: ?0' \
        -H 'sec-ch-ua-platform: "Linux"'

        Buscar no response por: 
            - grupos para extrair os ids dos grupos que o funcionário pertence
            EX: de estrutura que virá: "grupos": 
            [
                {
                    "grupo_id": 599,
                    "grupo_nome": "Geral",
                    "supervisor": false
                }
            ],
            "setores": [
                {
                    "base_funcionario_setor_supervisor": false,
                    "setor_id": 993,
                    "setor_nome": "Gerenciamento do sistema"
                }
            ],
            "departamento_id": 18

    Converter na seguinte estrutura:
    user: {
        departamento_id: x,
        setores_ids: [x,y,z],
        grupos_ids: [x,y,z]
    }

    salvar o registro em um arquivo json, criar se não existir

    Em seguida:

    - Loop para varrer os grupos removendo o funcionário do grupo:
        - chamada para remover o funcionario do grupo:
        curl --url 'DOMINIO_URL_AQUI/remoto/gerencia/admin/grupo/599/funcionarios' \
        -X 'DELETE' \
        -H 'Accept: */*' \
        -H 'Accept-Language: pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7' \
        -H 'Connection: keep-alive' \
        -H 'Content-Type: application/json; charset=UTF-8' \
        -b '_dd_s=<COOKIE_DD_S>; NovoRevan=TOKEN_AQUI' \
        -H 'Origin: DOMINIO_URL_AQUI' \
        -H 'Referer: DOMINIO_URL_AQUI/' \
        -H 'Sec-Fetch-Dest: empty' \
        -H 'Sec-Fetch-Mode: cors' \
        -H 'Sec-Fetch-Site: same-origin' \
        -H 'User-Agent: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36' \
        -H 'X-Auth-Brisanet: <X_AUTH_BRISANET>' \
        -H 'sec-ch-ua: "Not-A.Brand";v="99", "Google Chrome";v="157", "Chromium";v="157"' \
        -H 'sec-ch-ua-mobile: ?0' \
        -H 'sec-ch-ua-platform: "Linux"' \
        --data-raw '{"funcionarios":[{"id":"USER_ID"}]}'

    - Loop para varrer os setores_ids
        - chamada para remover o funcionário do setor
        curl --url 'DOMINIO_URL_AQUI/remoto/gerencia/admin/funcionario/setor/993' \
        -X 'DELETE' \
        -H 'Accept: */*' \
        -H 'Accept-Language: pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7' \
        -H 'Connection: keep-alive' \
        -H 'Content-Type: application/json; charset=UTF-8' \
        -b '_dd_s=<COOKIE_DD_S>; NovoRevan=TOKEN_AQUI' \
        -H 'Origin: DOMINIO_URL_AQUI' \
        -H 'Referer: DOMINIO_URL_AQUI/' \
        -H 'Sec-Fetch-Dest: empty' \
        -H 'Sec-Fetch-Mode: cors' \
        -H 'Sec-Fetch-Site: same-origin' \
        -H 'User-Agent: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36' \
        -H 'X-Auth-Brisanet: <X_AUTH_BRISANET>' \
        -H 'sec-ch-ua: "Not-A.Brand";v="99", "Google Chrome";v="157", "Chromium";v="157"' \
        -H 'sec-ch-ua-mobile: ?0' \
        -H 'sec-ch-ua-platform: "Linux"' \
        --data-raw '{"funcionarios":[{"id":"USER_ID"}]}'

    - chamada para adicionar o funcionário em novo departamento:
    curl --url 'DOMINIO_URL_AQUI/remoto/gerencia/admin/funcionario/10059/departamento' \
  -X 'PUT' \
  -H 'Accept: */*' \
  -H 'Accept-Language: pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7' \
  -H 'Connection: keep-alive' \
  -H 'Content-Type: application/json; charset=UTF-8' \
  -b '_dd_s=<COOKIE_DD_S>; NovoRevan=TOKEN_AQUI' \
  -H 'Origin: DOMINIO_URL_AQUI' \
  -H 'Referer: DOMINIO_URL_AQUI/' \
  -H 'Sec-Fetch-Dest: empty' \
  -H 'Sec-Fetch-Mode: cors' \
  -H 'Sec-Fetch-Site: same-origin' \
  -H 'User-Agent: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36' \
  -H 'X-Auth-Brisanet: <X_AUTH_BRISANET>' \
  -H 'sec-ch-ua: "Not-A.Brand";v="99", "Google Chrome";v="157", "Chromium";v="157"' \
  -H 'sec-ch-ua-mobile: ?0' \
  -H 'sec-ch-ua-platform: "Linux"' \
  --data-raw '{"base_departamento_id":COD_DEPARTAMENTO_AQUI}'

  APÓS ALTERAR O DEPARTAMENTO:
  - adicionar em novo setor:
  curl --url 'DOMINIO_URL_AQUI/remoto/gerencia/admin/funcionario/setor/993' \
  -H 'Accept: */*' \
  -H 'Accept-Language: pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7' \
  -H 'Connection: keep-alive' \
  -H 'Content-Type: application/json; charset=UTF-8' \
  -b '_dd_s=<COOKIE_DD_S>; NovoRevan=TOKEN_AQUI' \
  -H 'Origin: DOMINIO_URL_AQUI' \
  -H 'Referer: DOMINIO_URL_AQUI/' \
  -H 'Sec-Fetch-Dest: empty' \
  -H 'Sec-Fetch-Mode: cors' \
  -H 'Sec-Fetch-Site: same-origin' \
  -H 'User-Agent: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36' \
  -H 'X-Auth-Brisanet: <X_AUTH_BRISANET>' \
  -H 'sec-ch-ua: "Not-A.Brand";v="99", "Google Chrome";v="157", "Chromium";v="157"' \
  -H 'sec-ch-ua-mobile: ?0' \
  -H 'sec-ch-ua-platform: "Linux"' \
  --data-raw '{"funcionarios":[{"id":user_id,"supervisor":false}]}'

- adicionando em novo grupo:
    curl --url 'DOMINIO_URL_AQUI/remoto/gerencia/admin/grupo/599/funcionarios' \
  -H 'Accept: */*' \
  -H 'Accept-Language: pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7' \
  -H 'Connection: keep-alive' \
  -H 'Content-Type: application/json; charset=UTF-8' \
  -b '_dd_s=<COOKIE_DD_S>; NovoRevan=TOKEN_AQUI' \
  -H 'Origin: DOMINIO_URL_AQUI' \
  -H 'Referer: DOMINIO_URL_AQUI/' \
  -H 'Sec-Fetch-Dest: empty' \
  -H 'Sec-Fetch-Mode: cors' \
  -H 'Sec-Fetch-Site: same-origin' \
  -H 'User-Agent: Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36' \
  -H 'X-Auth-Brisanet: <X_AUTH_BRISANET>' \
  -H 'sec-ch-ua: "Not-A.Brand";v="99", "Google Chrome";v="157", "Chromium";v="157"' \
  -H 'sec-ch-ua-mobile: ?0' \
  -H 'sec-ch-ua-platform: "Linux"' \
  --data-raw '{"funcionarios":[{"id":USER_ID,"supervisor":false}]}'

CASO HAJA ALGUM ERRO, LOGAR NO CONSOLE DURANTE A EXECUÇÃO DO SCRIPT
