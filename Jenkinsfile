        stage('Docker Hub Push') {
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: 'dockerhub-trispa-v2',
                        usernameVariable: 'DOCKER_USER',
                        passwordVariable: 'DOCKER_TOKEN'
                    )
                ]) {
                    powershell '''
                        $ErrorActionPreference = "Stop"

                        $context = (docker context show).Trim()
                        $engine = (docker context inspect $context --format '{{.Endpoints.docker.Host}}').Trim()

                        $image = '{0}:ci-{1}' -f $env:IMAGE_NAME, $env:BUILD_NUMBER

                        $config = Join-Path $env:TEMP ("docker-auth-" + [guid]::NewGuid())

                        New-Item -ItemType Directory -Path $config | Out-Null

                        try {
                            $pair = $env:DOCKER_USER.Trim() + ":" + $env:DOCKER_TOKEN.Trim()

                            $auth = [Convert]::ToBase64String(
                                [Text.Encoding]::UTF8.GetBytes($pair)
                            )

                            $dockerConfig = @{
                                auths = @{
                                    "https://index.docker.io/v1/" = @{
                                        auth = $auth
                                    }
                                }
                            } | ConvertTo-Json -Depth 5

                            [IO.File]::WriteAllText(
                                (Join-Path $config "config.json"),
                                $dockerConfig,
                                (New-Object System.Text.UTF8Encoding($false))
                            )

                            docker --config $config --host $engine push $image

                            if ($LASTEXITCODE -ne 0) {
                                throw "Docker Hub push failed"
                            }

                            Write-Host "Docker Hub push successful"
                        } finally {
                            Remove-Item -LiteralPath $config -Recurse -Force
                        }
                    '''
                }
            }
        }