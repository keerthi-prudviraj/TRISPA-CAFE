pipeline {
  agent any
  stages {
    stage('Install') {
      steps { sh 'npm install' }
    }
    stage('Typecheck') {
      steps { sh 'npm run lint' }
    }
    stage('Test') {
      steps { sh 'npm test' }
    }
    stage('Build') {
      steps { sh 'npm run build' }
    }
  }
}
