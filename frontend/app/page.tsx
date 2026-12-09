export default function Home() {
    return (
        <main className="flex min-h-[calc(100vh-4rem)] flex-col items-center justify-center bg-gray-50 px-6 text-center">

            <h1 className="mb-4 text-5xl font-bold text-gray-900">
                Welcome to SmartQueue
            </h1>

            <p className="max-w-2xl text-lg text-gray-600">
                A smart digital queue management system.
                Join queues remotely, track your position in real time
                and spend less time waiting.
            </p>

            <p className="mt-6 text-sm text-gray-500">
                Sign in or create an account to get started.
            </p>

        </main>
    );
}