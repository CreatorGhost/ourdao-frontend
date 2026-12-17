'use client'

/**
 * Wallet connect button backed by the wallet context. Exposes both
 * a plain <ConnectButton /> and a <ConnectButton.Custom> render-prop variant
 * for pages that need custom layout around the connect/account state.
 */
import type { ReactNode } from 'react'
import toast from 'react-hot-toast'
import { useWallet } from '@/lib/wallet'
import { mapWalletKitError } from '@/lib/wallet-errors'
import { formatStellarAddress } from '@/lib/stellar'
import { Button } from '@/components/ui/button'

interface CustomRenderProps {
  account?: { address: string; displayName: string }
  chain: { unsupported: boolean }
  openConnectModal: () => void
  openAccountModal: () => void
  mounted: boolean
  authenticationStatus: 'authenticated' | 'unauthenticated'
}

function ConnectButton() {
  const { address, isConnected, connect, connectWithKit, disconnect, connecting } = useWallet()

  const handleConnect = async () => {
    try {
      await connect()
    } catch (err) {
      toast.error(mapWalletKitError(err))
    }
  }

  const handleConnectWithKit = async () => {
    if (!connectWithKit) return
    try {
      await connectWithKit()
    } catch (err) {
      toast.error(mapWalletKitError(err))
    }
  }

  if (isConnected && address) {
    return (
      <Button variant="outline" onClick={disconnect} title={address}>
        {formatStellarAddress(address)}
      </Button>
    )
  }
  return (
    <div className="flex items-center gap-1">
      <Button onClick={handleConnect} disabled={connecting}>
        {connecting ? 'Connecting…' : 'Connect Wallet'}
      </Button>
      {typeof connectWithKit === 'function' && (
        <Button variant="ghost" size="sm" onClick={handleConnectWithKit} disabled={connecting}>
          More wallets
        </Button>
      )}
    </div>
  )
}

function Custom({ children }: { children: (props: CustomRenderProps) => ReactNode }) {
  const { address, isConnected, connect, disconnect, networkMismatch } = useWallet()
  return (
    <>
      {children({
        account:
          isConnected && address
            ? { address, displayName: formatStellarAddress(address) }
            : undefined,
        chain: { unsupported: networkMismatch },
        openConnectModal: connect,
        openAccountModal: disconnect,
        mounted: true,
        authenticationStatus: isConnected ? 'authenticated' : 'unauthenticated',
      })}
    </>
  )
}

ConnectButton.Custom = Custom

export { ConnectButton }
